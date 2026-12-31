//! Arbre de travail : lecture de l'état (non indexé, indexé) avec `gix`, écritures (Stage all,
//! Unstage all) par le binaire `git`, et surveillance du système de fichiers par `notify`.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use notify::{RecursiveMode, Watcher};

use crate::shown_refs;
use crate::worktree::{git_dirs, is_gone, outside_dirs, snapshot};
use crate::{read_error, read_operation, ChangeStatus, FileChange, GitError};

/// Fichiers modifiés de l'arbre de travail, triés par chemin.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct WorkingTree {
    /// Modifiés, supprimés ou non suivis (`Untracked` ; intention d'ajout : `Added`), par rapport à l'index.
    pub unstaged: Vec<FileChange>,
    /// Différences entre l'index et `HEAD`.
    pub staged: Vec<FileChange>,
}

impl WorkingTree {
    /// Aucun fichier modifié, ni indexé ni non indexé.
    pub fn is_clean(&self) -> bool {
        self.unstaged.is_empty() && self.staged.is_empty()
    }
}

fn change(path: &gix::bstr::BStr, status: ChangeStatus) -> FileChange {
    FileChange {
        path: path.to_string(),
        status,
        old_path: None,
    }
}

/// Lit l'arbre de travail du dépôt `path` : lecture seule (l'index n'est pas réécrit), renommages
/// détectés seulement dans l'index contre `HEAD` (un déplacement non indexé reste supprimé et non suivi),
/// fichiers non suivis listés un à un.
pub fn read_working_tree(path: &Path) -> Result<WorkingTree, GitError> {
    read_with_repositories(path).map(|(tree, _)| tree)
}

/// Comme `read_working_tree`, avec le nombre de dépôts Git imbriqués non suivis : ils ne sont pas des fichiers à
/// indexer, mais partent avec le dossier.
pub(crate) fn read_with_repositories(path: &Path) -> Result<(WorkingTree, u32), GitError> {
    use gix::dir::entry::Status as DirStatus;
    use gix::status::index_worktree::Item as WorktreeItem;
    use gix::status::plumbing::index_as_worktree::{Change, EntryStatus};
    use gix::status::Item;

    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let platform = repo
        .status(gix::progress::Discard)
        .map_err(|e| read_error(&e))?
        .untracked_files(gix::status::UntrackedFiles::Files)
        .index_worktree_rewrites(None)
        .tree_index_track_renames(gix::status::tree_index::TrackRenames::Given(
            gix::diff::Rewrites::default(),
        ));
    let mut tree = WorkingTree::default();
    let mut repositories = 0;
    for item in platform
        .into_iter(Vec::<gix::bstr::BString>::new())
        .map_err(|e| read_error(&e))?
    {
        match item.map_err(|e| read_error(&e))? {
            Item::IndexWorktree(WorktreeItem::Modification {
                rela_path, status, ..
            }) => match status {
                EntryStatus::Change(Change::Removed) => {
                    tree.unstaged
                        .push(change(rela_path.as_ref(), ChangeStatus::Deleted));
                }
                EntryStatus::Conflict { .. } => {
                    tree.unstaged
                        .push(change(rela_path.as_ref(), ChangeStatus::Conflicted));
                }
                EntryStatus::Change(_) => {
                    tree.unstaged
                        .push(change(rela_path.as_ref(), ChangeStatus::Modified));
                }
                EntryStatus::IntentToAdd => {
                    tree.unstaged
                        .push(change(rela_path.as_ref(), ChangeStatus::Added));
                }
                EntryStatus::NeedsUpdate(_) => {}
            },
            Item::IndexWorktree(WorktreeItem::DirectoryContents { entry, .. }) => {
                let is_file = matches!(
                    entry.disk_kind,
                    Some(gix::dir::entry::Kind::File | gix::dir::entry::Kind::Symlink)
                );
                if entry.status == DirStatus::Untracked && is_file {
                    tree.unstaged
                        .push(change(entry.rela_path.as_ref(), ChangeStatus::Untracked));
                } else if entry.status == DirStatus::Untracked
                    && entry.disk_kind == Some(gix::dir::entry::Kind::Repository)
                {
                    repositories += 1;
                }
            }
            Item::IndexWorktree(WorktreeItem::Rewrite { .. }) => {}
            Item::TreeIndex(diff) => {
                use gix::diff::index::Change as Staged;
                if let Staged::Rewrite {
                    source_location,
                    location,
                    copy: false,
                    ..
                } = &diff
                {
                    tree.staged.push(FileChange {
                        path: location.to_string(),
                        status: ChangeStatus::Renamed,
                        old_path: Some(source_location.to_string()),
                    });
                    continue;
                }
                let status = match diff {
                    Staged::Addition { .. } => ChangeStatus::Added,
                    Staged::Deletion { .. } => ChangeStatus::Deleted,
                    _ => ChangeStatus::Modified,
                };
                tree.staged.push(change(diff.location(), status));
            }
        }
    }
    // Un fichier en conflit n'est listé qu'une fois : l'index ne le porte pas comme un changement.
    let conflicted: Vec<String> = tree
        .unstaged
        .iter()
        .filter(|f| f.status == ChangeStatus::Conflicted)
        .map(|f| f.path.clone())
        .collect();
    tree.staged.retain(|f| !conflicted.contains(&f.path));
    tree.unstaged.sort_by(|a, b| a.path.cmp(&b.path));
    tree.unstaged.dedup_by(|b, a| {
        a.path == b.path
            && a.status == ChangeStatus::Conflicted
            && b.status == ChangeStatus::Conflicted
    });
    tree.staged.sort_by(|a, b| a.path.cmp(&b.path));
    Ok((tree, repositories))
}

/// Dernier état connu par dépôt : ce que l'interface a reçu, que ce soit d'une écriture d'Octogit
/// ou du dernier événement du watcher. Un changement du système de fichiers qui redonne cet état
/// (cas des écritures d'Octogit) n'est pas signalé.
fn known() -> &'static Mutex<HashMap<PathBuf, WorkingTree>> {
    static KNOWN: OnceLock<Mutex<HashMap<PathBuf, WorkingTree>>> = OnceLock::new();
    KNOWN.get_or_init(Mutex::default)
}

pub(crate) fn key(path: &Path) -> PathBuf {
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

/// Comme `read_working_tree`, pour l'état montré à l'interface : il est retenu, et un watcher lancé ensuite
/// rapporte aussitôt un changement survenu entre cette lecture et sa mise en place.
pub fn read_working_tree_shown(path: &Path) -> Result<WorkingTree, GitError> {
    let tree = read_working_tree(path)?;
    remember(path, &tree);
    Ok(tree)
}

pub(crate) fn remember(path: &Path, tree: &WorkingTree) {
    if let Ok(mut map) = known().lock() {
        map.insert(key(path), tree.clone());
    }
}

/// Écritures d'Octogit en cours, par dépôt : leur nombre et une génération, augmentée à chaque début et à
/// chaque fin. Pendant une écriture (un `git switch` réécrit l'arbre avant l'index), l'état lu est passager :
/// le watcher ne le publie pas, et jette une lecture qu'une écriture a chevauchée.
fn writes() -> &'static Mutex<HashMap<PathBuf, (usize, u64)>> {
    static WRITES: OnceLock<Mutex<HashMap<PathBuf, (usize, u64)>>> = OnceLock::new();
    WRITES.get_or_init(Mutex::default)
}

/// Verrou qui survit à un fil paniqué : les compteurs restent justes, la surveillance continue.
pub(crate) fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// Génération du dépôt, si aucune écriture d'Octogit n'y est en cours.
fn idle_generation(map: &HashMap<PathBuf, (usize, u64)>, key: &Path) -> Option<u64> {
    match map.get(key) {
        Some((0, generation)) => Some(*generation),
        Some(_) => None,
        None => Some(0),
    }
}

/// Écriture d'Octogit : tant qu'elle vit, le watcher ne publie rien ; à sa fin, même quand Git refuse ou échoue,
/// il reprend et relit. Une écriture qui rend l'arbre relu le retient (`remember`) avant de finir : le watcher,
/// aussi lente que soit la relecture, ne le prend pas pour un changement extérieur. Sur un échec, l'état laissé
/// n'est pas retenu : l'interface ne relit pas l'arbre, seul le watcher le lui donne.
pub(crate) struct OctogitWrite {
    key: PathBuf,
}

impl OctogitWrite {
    pub(crate) fn start(path: &Path) -> Self {
        let key = key(path);
        let mut map = lock(writes());
        let entry = map.entry(key.clone()).or_insert((0, 0));
        entry.0 += 1;
        entry.1 += 1;
        drop(map);
        OctogitWrite { key }
    }
}

impl Drop for OctogitWrite {
    fn drop(&mut self) {
        let mut map = lock(writes());
        if let Some(entry) = map.get_mut(&self.key) {
            entry.0 = entry.0.saturating_sub(1);
            entry.1 += 1;
        }
    }
}

/// Lance `git` dans `path` ; ne demande jamais de saisie.
fn run_git(path: &Path, args: &[&str]) -> Result<(), GitError> {
    let output = crate::process::command("git")
        .arg("-C")
        .arg(path)
        .args(args)
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(Stdio::null())
        .output()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?;
    if output.status.success() {
        Ok(())
    } else {
        Err(GitError::Read(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ))
    }
}

/// Vrai si des fichiers suivis ont des modifications non commitées, indexées ou non (les fichiers non suivis ne
/// comptent pas). Lecture seule : aucun verrou optionnel, l'index n'est pas réécrit. Seule lecture partagée de
/// ce refus (checkout, merge, rebase, cherry-pick, revert, pull).
pub fn has_uncommitted_changes(path: &Path) -> Result<bool, GitError> {
    let output = crate::process::command("git")
        .arg("--no-optional-locks")
        .arg("-C")
        .arg(path)
        .args(["status", "--porcelain", "--untracked-files=no"])
        .stdin(Stdio::null())
        .output()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?;
    if !output.status.success() {
        return Err(GitError::Read(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ));
    }
    Ok(!output.stdout.iter().all(u8::is_ascii_whitespace))
}

/// Stage all : tout l'arbre de travail passe dans l'index (fichiers non suivis compris), puis
/// relit l'état. Écriture d'Octogit : le watcher ne la signale pas.
pub fn stage_all(path: &Path) -> Result<WorkingTree, GitError> {
    let _write = OctogitWrite::start(path);
    run_git(path, &["add", "--all"])?;
    let tree = read_working_tree(path)?;
    remember(path, &tree);
    Ok(tree)
}

/// Unstage all : l'index revient à `HEAD` (sans `HEAD` : l'index est vidé), l'arbre de travail
/// est intact. Écriture d'Octogit : le watcher ne la signale pas.
pub fn unstage_all(path: &Path) -> Result<WorkingTree, GitError> {
    let _write = OctogitWrite::start(path);
    run_git(path, &["reset", "--quiet"])?;
    let tree = read_working_tree(path)?;
    remember(path, &tree);
    Ok(tree)
}

/// Commit des fichiers indexés (ou amend du dernier commit) par le binaire `git`, qui lit l'identité,
/// la signature et `core.sshCommand` du `.git/config` local. Le message est le résumé, puis une ligne
/// vide et la description si elle n'est pas vide. Rien n'est indexé automatiquement ; un refus de Git
/// (rien d'indexé, hook, signature) rend sa sortie brute. Rend le nouvel état de l'arbre de travail.
/// Écriture d'Octogit : le watcher ne la signale pas.
pub fn commit(
    path: &Path,
    summary: &str,
    description: &str,
    amend: bool,
) -> Result<WorkingTree, GitError> {
    commit_in(path, summary, description, amend, false, None)
}

/// Amend du seul message du dernier commit (`git commit --amend --only`, sans chemin) : le commit garde
/// son parent et l'arbre de `HEAD` ; l'index et l'arbre de travail ne sont pas touchés. Auteur
/// (`--reset-author`), committer et signature : ceux du `.git/config` local. Refuse un résumé vide ; un refus de Git rend sa sortie brute.
/// Rend le nouvel état de l'arbre de travail. Écriture d'Octogit : le watcher ne la signale pas.
pub fn amend_message(
    path: &Path,
    summary: &str,
    description: &str,
) -> Result<WorkingTree, GitError> {
    commit_in(path, summary, description, true, true, None)
}

/// Comme `amend_message`, avec le `HOME` des sous-processus fixé (tests : un `~/.gitconfig` factice).
pub fn amend_message_with_home(
    path: &Path,
    summary: &str,
    description: &str,
    home: &Path,
) -> Result<WorkingTree, GitError> {
    commit_in(path, summary, description, true, true, Some(home))
}

/// Comme `commit`, avec le `HOME` des sous-processus fixé (tests : un `~/.gitconfig` factice).
pub fn commit_with_home(
    path: &Path,
    summary: &str,
    description: &str,
    amend: bool,
    home: &Path,
) -> Result<WorkingTree, GitError> {
    commit_in(path, summary, description, amend, false, Some(home))
}

fn commit_in(
    path: &Path,
    summary: &str,
    description: &str,
    amend: bool,
    only: bool,
    home: Option<&Path>,
) -> Result<WorkingTree, GitError> {
    use std::io::Write;

    // Seul Continue termine un merge en cours (CA-21) : jamais de commit ni d'amend entre-temps.
    let merging = crate::process::command("git")
        .arg("-C")
        .arg(path)
        .args(["rev-parse", "-q", "--verify", "MERGE_HEAD"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?
        .success();
    if merging {
        return Err(GitError::Read("Merge in progress".to_string()));
    }

    let summary = summary.trim();
    if summary.is_empty() {
        return Err(GitError::Read("Summary required".to_string()));
    }
    let description = description.trim();
    let message = if description.is_empty() {
        format!("{summary}\n")
    } else {
        format!("{summary}\n\n{description}\n")
    };
    let mut command = crate::process::command("git");
    command
        .arg("-C")
        .arg(path)
        .args(["commit", "--quiet", "--cleanup=whitespace", "-F", "-"])
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    if amend {
        command.arg("--amend");
    }
    if only {
        // Amend du message seul : l'auteur devient l'identité du `.git/config` local (CA-28, CA-14).
        command.args(["--only", "--reset-author"]);
    }
    if let Some(home) = home {
        command.env("HOME", home);
    }
    // Hooks compris : ce qu'ils écrivent est passager jusqu'à la fin du commit.
    let _write = OctogitWrite::start(path);
    let mut child = command
        .spawn()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(message.as_bytes())
            .map_err(|e| GitError::Read(format!("cannot write the message: {e}")))?;
    }
    let output = child
        .wait_with_output()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?;
    if !output.status.success() {
        let raw = format!(
            "{}{}",
            String::from_utf8_lossy(&output.stdout),
            String::from_utf8_lossy(&output.stderr)
        );
        return Err(GitError::Read(raw.trim().to_string()));
    }
    let tree = read_working_tree(path)?;
    remember(path, &tree);
    Ok(tree)
}

/// Rafale regroupée : l'état est relu quand plus rien ne bouge depuis ce délai...
const QUIET: Duration = Duration::from_millis(100);
/// ... ou au plus ce délai après le premier événement d'une rafale qui ne s'arrête pas.
const LONGEST_BURST: Duration = Duration::from_millis(400);

/// Surveille le dépôt (arbre de travail et `.git/`) et appelle `on_change` avec le nouvel état
/// quand il a changé hors d'Octogit. Arrêté quand il est lâché.
pub struct WorkingTreeWatcher {
    _watcher: notify::RecommendedWatcher,
    stop: Arc<AtomicBool>,
    thread: Option<JoinHandle<()>>,
}

impl WorkingTreeWatcher {
    /// Le système de fichiers est surveillé dès le retour de cette fonction.
    pub fn start(
        path: &Path,
        on_change: impl Fn(WorkingTree) + Send + 'static,
    ) -> Result<Self, GitError> {
        Self::start_with_config(path, on_change, || {})
    }

    /// Comme `start`, et `on_config` est appelé quand le contenu de `.git/config` a changé (identité
    /// modifiée au terminal, par exemple), qu'une écriture vienne d'Octogit ou d'ailleurs.
    pub fn start_with_config(
        path: &Path,
        on_change: impl Fn(WorkingTree) + Send + 'static,
        on_config: impl Fn() + Send + 'static,
    ) -> Result<Self, GitError> {
        Self::start_with_events(path, on_change, on_config, || {})
    }

    /// Comme `start_with_config`, et `on_repository` est appelé quand le dépôt est à relire : une branche, un tag ou une
    /// `origin/…` créé, déplacé ou supprimé hors d'Octogit, ou la liste des worktrees changée, c'est-à-dire un worktree
    /// ajouté ou retiré (`path` lui-même, s'il est lié, compris), ou un autre que `path` qui change de branche ou
    /// de commit détaché. Un worktree lié a son index, sa HEAD et le `.git/config` partagé hors de son dossier : ces
    /// dossiers sont surveillés aussi.
    pub fn start_with_events(
        path: &Path,
        on_change: impl Fn(WorkingTree) + Send + 'static,
        on_config: impl Fn() + Send + 'static,
        on_repository: impl Fn() + Send + 'static,
    ) -> Result<Self, GitError> {
        let dirs = git_dirs(path)?;
        // Surveillance d'abord, lecture ensuite : un changement fait pendant la mise en place n'est jamais
        // perdu (inotify, sous Linux, ne rapporte rien d'antérieur à la surveillance).
        let (tx, rx) = mpsc::channel();
        let mut watcher = notify::recommended_watcher(tx).map_err(|e| read_error(&e))?;
        watcher
            .watch(path, RecursiveMode::Recursive)
            .map_err(|e| read_error(&e))?;
        for (dir, recursive) in outside_dirs(path, &dirs) {
            let mode = if recursive {
                RecursiveMode::Recursive
            } else {
                RecursiveMode::NonRecursive
            };
            watcher.watch(&dir, mode).map_err(|e| read_error(&e))?;
        }
        let initial = read_working_tree(path)?;
        // L'interface a lu l'état avant la surveillance : s'il a changé depuis, il est rapporté aussitôt.
        let changed_since_read = known()
            .lock()
            .is_ok_and(|map| map.get(&key(path)).is_some_and(|read| read != &initial));
        remember(path, &initial);
        let config_file = dirs.common.join("config");
        let linked = dirs.own != dirs.common;
        let mut last_config = std::fs::read(&config_file).ok();
        let mut last_worktrees = snapshot(path);
        // Les refs aussi ont été montrées avant la surveillance.
        let refs_since_read = shown_refs::changed(path);
        // Lue avant le fil : une opération commencée juste après `start` est ainsi toujours rapportée.
        let initial_operation = read_operation(path).ok().flatten();
        let stop = Arc::new(AtomicBool::new(false));
        let thread = {
            let stop = stop.clone();
            let path = path.to_path_buf();
            let git_objects = dirs.common.join("objects");
            std::thread::spawn(move || {
                let mut last_operation = initial_operation;
                let mut gone = false;
                let repo_key = key(&path);
                if changed_since_read {
                    on_change(initial);
                }
                if refs_since_read == Some(true) {
                    on_repository();
                }
                let report_refs = || match shown_refs::changed(&path) {
                    Some(changed) => {
                        if changed {
                            on_repository();
                        }
                        None
                    }
                    None => Some(Instant::now() + QUIET),
                };
                // Quand comparer de nouveau les refs, retenues par un geste d'Octogit en cours.
                let mut refs_due = refs_since_read.is_none().then(Instant::now);
                let mut burst: Option<(Instant, Instant)> = None;
                while !stop.load(Ordering::SeqCst) {
                    match rx.recv_timeout(Duration::from_millis(25)) {
                        Ok(Ok(event)) => {
                            // Les objets de Git n'influent pas sur l'état : ni lus, ni comptés.
                            if event.paths.iter().all(|p| p.starts_with(&git_objects)) {
                                continue;
                            }
                            let now = Instant::now();
                            burst = Some((burst.map_or(now, |(first, _)| first), now));
                        }
                        Ok(Err(_)) => {}
                        Err(RecvTimeoutError::Timeout) => {}
                        Err(RecvTimeoutError::Disconnected) => break,
                    }
                    if refs_due.is_some_and(|at| Instant::now() >= at) {
                        refs_due = report_refs();
                    }
                    let Some((first, last)) = burst else { continue };
                    if last.elapsed() < QUIET && first.elapsed() < LONGEST_BURST {
                        continue;
                    }
                    // Écriture d'Octogit en cours : l'arbre est passager, la rafale attend sa fin.
                    let Some(generation) = idle_generation(&lock(writes()), &repo_key) else {
                        continue;
                    };
                    burst = None;
                    let config = std::fs::read(&config_file).ok();
                    if config != last_config {
                        last_config = config;
                        on_config();
                    }
                    // Le worktree ouvert a disparu : annoncé une fois, il n'a plus d'arbre à lire.
                    if linked && is_gone(&path) {
                        if !std::mem::replace(&mut gone, true) {
                            on_repository();
                        }
                        continue;
                    }
                    gone = false;
                    let worktrees = snapshot(&path);
                    if worktrees.is_some() && worktrees != last_worktrees {
                        last_worktrees = worktrees;
                        on_repository();
                    }
                    refs_due = report_refs();
                    let Ok(tree) = read_working_tree(&path) else {
                        continue;
                    };
                    // Gardé jusqu'à la publication : aucune écriture ne commence entre la vérification et l'envoi.
                    let writing = lock(writes());
                    if idle_generation(&writing, &repo_key) != Some(generation) {
                        // Une écriture a chevauché la lecture : relue une fois l'arbre au calme.
                        let now = Instant::now();
                        burst = Some((now, now));
                        continue;
                    }
                    let changed = known().lock().is_ok_and(|mut map| {
                        let same = map.get(&key(&path)) == Some(&tree);
                        if !same {
                            map.insert(key(&path), tree.clone());
                        }
                        !same
                    });
                    // Une opération qui commence ou finit (`MERGE_HEAD`, `rebase-merge/`, `CHERRY_PICK_HEAD`,
                    // `REVERT_HEAD`) est rapportée même si l'arbre est le même (S-40, CA-15).
                    let operation = read_operation(&path).ok().flatten();
                    let operation_changed = operation != last_operation;
                    last_operation = operation;
                    if changed || operation_changed {
                        on_change(tree);
                    }
                    drop(writing);
                }
            })
        };
        Ok(WorkingTreeWatcher {
            _watcher: watcher,
            stop,
            thread: Some(thread),
        })
    }
}

impl Drop for WorkingTreeWatcher {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
    }
}
