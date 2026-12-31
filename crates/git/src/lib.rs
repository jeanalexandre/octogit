//! Lecture de dépôts Git avec `gix` (graphe, refs). Aucune dépendance à Tauri.

mod branch;
mod checkout;
mod cherry_pick;
mod clone;
mod conflict;
mod diff;
mod failure;
mod fetch;
mod force_push;
mod graph;
mod integrate;
mod interactive_rebase;
mod operation;
mod process;
mod pull;
mod push;
mod rebase_plan;
mod rename;
mod reset;
mod rewrite;
mod shown_refs;
mod stage;
mod stash;
mod tag;
mod unpushed;
mod working_tree;
mod worktree;

use std::fmt;
use std::path::Path;

pub use branch::{
    check_branch_name, create_branch, delete_branch, delete_remote_branch, plan_delete_branch,
    plan_delete_remote_branch, rename_branch, BranchError, BranchNameCheck, DeletePlan,
};
pub use checkout::{checkout, CheckoutError};
pub use cherry_pick::{
    cherry_pick, cherry_pick_with_home, current_branch, refuse_merge_commit, revert,
    revert_with_home,
};
pub use clone::{
    clone, clone_with, destination_not_empty, github_ssh_url, parse_progress, CloneError,
    CloneProgress, CLONE_TIMEOUT,
};
pub use conflict::{
    list_conflicts, list_stash_conflicts, read_conflict_file, resolve_conflict_file,
    resolve_unmergeable, ConflictContent, ConflictEntry, ConflictGroup, ConflictList, ConflictSide,
    Keep, MergedStatus, NonMergeable,
};
pub use diff::{
    read_file_diff, read_working_diff, DiffLine, DiffLineKind, FileDiff, FileDiffContent,
};
pub use failure::failure_text;
pub use fetch::{fetch, fetch_all, FetchError, FETCH_TIMEOUT};
pub use force_push::{force_push, read_rewrite, ForcePushError, OverwrittenCommit, Rewrite};
pub use graph::{layout, Edge, EdgeKind, GraphRow, LANE_COLORS};
pub use integrate::{
    abort_merge, continue_merge, continue_merge_with_home, merge, merge_with_home, rebase,
    rebase_with_home, MergeOutcome, OperationOutcome,
};
pub use interactive_rebase::{
    read_pushed_range, read_range_length, refuse_inapplicable_rebase, start_interactive_rebase,
    start_interactive_rebase_with_home, PushedRange, TodoAction, TodoEntry,
};
pub use operation::{
    abort_operation, continue_operation, continue_operation_with_home, read_operation,
    OperationKind, OperationState,
};
pub use pull::{pull, PullError, PullMode};
pub use push::{push, push_to, remotes, PushError};
pub use rebase_plan::{read_rebase_plan, RebasePlan, RebasePlanCommit};
pub use reset::{reset_branch, reset_hard, reset_hard_loss, LostCommit, ResetLoss, ResetMode};
pub use rewrite::{rewrite_identity, RewriteError, RewriteTarget};
pub use shown_refs::RefsWrite;
pub use stage::{discard_all, discard_file, stage_file, stage_lines, unstage_file, unstage_lines};
pub use stash::{
    stash_apply, stash_conflict_abort, stash_conflict_done, stash_drop, stash_pop, stash_push,
};
pub use tag::{
    check_tag_name, create_tag, delete_tag, push_tag, tag_on_origin, TagError, TagNameCheck,
};
pub use unpushed::{read_unpushed, read_unpushed_to, UnpushedCommit};
pub use working_tree::{
    amend_message, amend_message_with_home, commit, commit_with_home, has_uncommitted_changes,
    read_working_tree, read_working_tree_shown, stage_all, unstage_all, WorkingTree,
    WorkingTreeWatcher,
};
pub use worktree::{
    delete_worktree, head_commit, is_gone, main_worktree, plan_delete_worktree, read_worktrees,
    repository_root, worktree_using, DeleteWorktreeError, Worktree, WorktreeDeletion,
};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommitInfo {
    pub id: String,
    pub summary: String,
    pub author: String,
    pub author_email: String,
    /// Secondes depuis l'epoch (date de l'auteur).
    pub timestamp: i64,
    /// Identifiants des parents, le premier parent d'abord.
    pub parents: Vec<String>,
}

#[derive(Debug)]
pub enum GitError {
    NotARepository,
    Read(String),
}

impl fmt::Display for GitError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            GitError::NotARepository => write!(f, "not a Git repository"),
            GitError::Read(message) => write!(f, "{message}"),
        }
    }
}

impl std::error::Error for GitError {}

/// Vrai si `path` est la racine d'un dépôt Git lisible. Lecture seule : rien n'est créé dans `path`.
pub fn is_repository(path: &Path) -> bool {
    gix::open(path).is_ok()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RefKind {
    /// Branche locale.
    Branch,
    /// Branche distante (`origin/…`).
    Remote,
    Tag,
    Stash,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RefInfo {
    /// Nom court : `main`, `origin/main`, `v1.0.0`, `stash@{0}`.
    pub name: String,
    pub kind: RefKind,
    /// Commit désigné (un tag annoté est suivi jusqu'à son commit).
    pub target: String,
    /// Vrai pour la branche locale que HEAD désigne.
    pub current: bool,
    /// Branche distante suivie (configuration `branch.<nom>.remote` et `.merge`), si elle existe.
    pub upstream: Option<String>,
    /// Commits de la branche absents de sa branche distante suivie ; 0 sans suivi.
    pub ahead: u32,
    /// Commits de la branche distante suivie absents de la branche ; 0 sans suivi.
    pub behind: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ChangeStatus {
    Modified,
    Added,
    Deleted,
    /// Fichier non suivi : seul l'arbre de travail non indexé en rend.
    Untracked,
    /// Fichier en conflit (Pop ou Apply d'un stash) : seul l'arbre de travail en rend.
    Conflicted,
    /// Fichier renommé (seuil de similarité par défaut de Git) : `FileChange::old_path` porte l'ancien chemin.
    /// Seuls un commit et l'index contre `HEAD` en rendent ; un déplacement non indexé reste `Deleted` et `Untracked`.
    Renamed,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FileChange {
    pub path: String,
    pub status: ChangeStatus,
    /// Ancien chemin d'un fichier `Renamed` ; `None` sinon.
    pub old_path: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CommitDetailInfo {
    pub id: String,
    /// Message complet, tel qu'enregistré.
    pub message: String,
    pub author: String,
    pub email: String,
    /// Secondes depuis l'epoch (date de l'auteur).
    pub timestamp: i64,
    /// Une signature est présente (en-tête `gpgsig`, GPG ou SSH) ; sa validité n'est pas vérifiée.
    pub signed: bool,
    /// Identifiants des parents, le premier parent d'abord.
    pub parents: Vec<String>,
    /// Fichiers modifiés, triés par chemin. Pour un merge : par rapport au premier parent.
    /// Pour un commit racine : tous ses fichiers, ajoutés. Un renommage (similarité d'au moins 50 %)
    /// n'est listé qu'une fois, sous son nouveau chemin, avec `old_path`.
    pub files: Vec<FileChange>,
}

fn read_error(e: &dyn fmt::Display) -> GitError {
    GitError::Read(e.to_string())
}

/// Refs du dépôt avec le commit désigné ; `peeled` donne un `ObjectId` pour parcourir le graphe.
fn collect_refs(repo: &gix::Repository) -> Result<Vec<(RefInfo, gix::ObjectId)>, GitError> {
    let current = repo
        .head_name()
        .map_err(|e| read_error(&e))?
        .map(|name| name.as_bstr().to_string());
    let mut found: Vec<(RefInfo, gix::ObjectId)> = Vec::new();
    let platform = repo.references().map_err(|e| read_error(&e))?;
    for reference in platform.all().map_err(|e| read_error(&e))? {
        let mut reference = reference.map_err(|e| read_error(&e))?;
        let full = reference.name().as_bstr().to_string();
        let (kind, name) = if let Some(n) = full.strip_prefix("refs/heads/") {
            (RefKind::Branch, n)
        } else if let Some(n) = full.strip_prefix("refs/remotes/") {
            // `origin/HEAD` est un alias de la branche par défaut, pas une branche.
            if n.ends_with("/HEAD") {
                continue;
            }
            (RefKind::Remote, n)
        } else if let Some(n) = full.strip_prefix("refs/tags/") {
            (RefKind::Tag, n)
        } else {
            continue;
        };
        let Ok(commit) = reference.peel_to_commit() else {
            continue;
        };
        found.push((
            RefInfo {
                name: name.to_string(),
                kind,
                target: commit.id.to_string(),
                current: current.as_deref() == Some(full.as_str()),
                upstream: None,
                ahead: 0,
                behind: 0,
            },
            commit.id,
        ));
    }
    // Stashes : `refs/stash` est le plus récent, son reflog garde les autres (le plus récent d'abord en 0).
    if let Some(mut stash) = repo
        .try_find_reference("refs/stash")
        .map_err(|e| read_error(&e))?
    {
        let mut ids = Vec::new();
        let mut log = stash.log_iter();
        if let Some(lines) = log.rev().map_err(|e| read_error(&e))? {
            for line in lines {
                ids.push(line.map_err(|e| read_error(&e))?.new_oid);
            }
        }
        if ids.is_empty() {
            if let Ok(id) = stash.peel_to_id() {
                ids.push(id.detach());
            }
        }
        for (n, id) in ids.into_iter().enumerate() {
            found.push((
                RefInfo {
                    name: format!("stash@{{{n}}}"),
                    kind: RefKind::Stash,
                    target: id.to_string(),
                    current: false,
                    upstream: None,
                    ahead: 0,
                    behind: 0,
                },
                id,
            ));
        }
    }
    Ok(found)
}

/// Branches locales, `origin/…`, tags et stashes, avec le commit qu'ils désignent. Pour chaque
/// branche locale qui suit une branche distante, l'avance et le retard sur elle.
pub fn read_refs(path: &Path) -> Result<Vec<RefInfo>, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let found = collect_refs(&repo)?;
    with_counters(&repo, &found)
}

/// Comme `read_refs`, pour les refs montrées à l'interface : elles sont retenues, et un `WorkingTreeWatcher` ne rapporte
/// que ce qui en diffère. À lire avant les commits : une ref déplacée entre les deux lectures est alors rapportée.
pub fn read_refs_shown(path: &Path) -> Result<Vec<RefInfo>, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let found = collect_refs(&repo)?;
    shown_refs::remember(path, &found);
    with_counters(&repo, &found)
}

fn with_counters(
    repo: &gix::Repository,
    found: &[(RefInfo, gix::ObjectId)],
) -> Result<Vec<RefInfo>, GitError> {
    let config = repo.config_snapshot();
    let remotes: std::collections::HashMap<&str, gix::ObjectId> = found
        .iter()
        .filter(|(r, _)| r.kind == RefKind::Remote)
        .map(|(r, id)| (r.name.as_str(), *id))
        .collect();
    let mut refs = Vec::with_capacity(found.len());
    for (mut info, id) in found.iter().cloned() {
        if info.kind == RefKind::Branch {
            let setting = |key: &str| {
                config
                    .string(&format!("branch.{}.{key}", info.name))
                    .map(|v| v.to_string())
            };
            if let (Some(remote), Some(merge)) = (setting("remote"), setting("merge")) {
                let branch = merge.strip_prefix("refs/heads/").unwrap_or(&merge);
                let upstream = format!("{remote}/{branch}");
                if let Some(&upstream_id) = remotes.get(upstream.as_str()) {
                    info.ahead = count_only_in(repo, id, upstream_id)?;
                    info.behind = count_only_in(repo, upstream_id, id)?;
                    info.upstream = Some(upstream);
                }
            }
        }
        refs.push(info);
    }
    Ok(refs)
}

/// Commits atteignables depuis `tip` mais pas depuis `hidden`.
fn count_only_in(
    repo: &gix::Repository,
    tip: gix::ObjectId,
    hidden: gix::ObjectId,
) -> Result<u32, GitError> {
    let walk = repo
        .rev_walk([tip])
        .with_hidden([hidden])
        .all()
        .map_err(|e| read_error(&e))?;
    let mut count = 0;
    for info in walk {
        info.map_err(|e| read_error(&e))?;
        count += 1;
    }
    Ok(count)
}

/// Commits atteignables depuis HEAD, toutes les refs (branches locales, `origin/…`, tags,
/// stashes) et les worktrees en HEAD détachée, du plus récent au plus ancien, au plus `limit`. Un stash est un nœud dont seul le
/// premier parent est gardé : ses commits internes (index, fichiers non suivis) sont omis.
///
/// Limite connue : au-delà de `limit` commits (10 000 pour l'application), une ref plus ancienne
/// n'a pas de nœud dans le résultat. `read_refs` la renvoie quand même ; l'appelant l'affiche dans
/// la barre latérale sans étiquette dans le graphe.
pub fn read_commits(path: &Path, limit: usize) -> Result<Vec<CommitInfo>, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let head = repo.head().map_err(|e| read_error(&e))?;
    if head.is_unborn() {
        return Ok(Vec::new());
    }
    let mut tips = vec![repo.head_id().map_err(|e| read_error(&e))?.detach()];
    let mut internal = std::collections::HashSet::new();
    let mut stashes = std::collections::HashSet::new();
    for (info, id) in collect_refs(&repo)? {
        if info.kind == RefKind::Stash {
            let commit = repo.find_commit(id).map_err(|e| read_error(&e))?;
            internal.extend(commit.parent_ids().skip(1).map(|p| p.detach()));
            stashes.insert(id);
        }
        tips.push(id);
    }
    tips.extend(worktree::detached_heads(&repo));
    tips.sort();
    tips.dedup();
    let walk = repo
        .rev_walk(tips)
        .sorting(gix::revision::walk::Sorting::ByCommitTime(
            gix::traverse::commit::simple::CommitTimeOrder::NewestFirst,
        ))
        .all()
        .map_err(|e| read_error(&e))?;
    let mut commits = Vec::new();
    for info in walk {
        let info = info.map_err(|e| read_error(&e))?;
        if internal.contains(&info.id) {
            continue;
        }
        if commits.len() >= limit {
            break;
        }
        let commit = info.object().map_err(|e| read_error(&e))?;
        let message = commit.message().map_err(|e| read_error(&e))?;
        let author = commit.author().map_err(|e| read_error(&e))?;
        let keep = if stashes.contains(&info.id) {
            1
        } else {
            usize::MAX
        };
        commits.push(CommitInfo {
            id: info.id.to_string(),
            summary: message.summary().to_string(),
            author: author.name.to_string(),
            author_email: author.email.to_string(),
            timestamp: author.seconds(),
            parents: info
                .parent_ids
                .iter()
                .take(keep)
                .map(|id| id.to_string())
                .collect(),
        });
    }
    Ok(commits)
}

/// Identifiants, dans l'ordre du graphe (`read_commits`, même `limit`), des commits dont le message
/// complet (résumé et description) contient `query`, sans tenir compte de la casse. Vide si `query` l'est.
pub fn search_messages(path: &Path, query: &str, limit: usize) -> Result<Vec<String>, GitError> {
    let commits = read_commits(path, limit)?;
    let needle = query.to_lowercase();
    if needle.is_empty() {
        return Ok(Vec::new());
    }
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let mut found = Vec::new();
    for info in commits {
        let oid = gix::ObjectId::from_hex(info.id.as_bytes()).map_err(|e| read_error(&e))?;
        let commit = repo.find_commit(oid).map_err(|e| read_error(&e))?;
        let message = commit.message_raw().map_err(|e| read_error(&e))?;
        if message.to_string().to_lowercase().contains(&needle) {
            found.push(info.id);
        }
    }
    Ok(found)
}

/// Détail d'un commit : message, auteur, date, signature présente ou non, fichiers modifiés.
pub fn read_commit_detail(path: &Path, id: &str) -> Result<CommitDetailInfo, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    let oid = gix::ObjectId::from_hex(id.as_bytes()).map_err(|e| read_error(&e))?;
    let commit = repo.find_commit(oid).map_err(|e| read_error(&e))?;
    let author = commit.author().map_err(|e| read_error(&e))?;
    let message = commit
        .message_raw()
        .map_err(|e| read_error(&e))?
        .to_string();
    let signed = commit
        .decode()
        .map_err(|e| read_error(&e))?
        .extra_headers
        .iter()
        .any(|(name, _)| *name == "gpgsig" || *name == "gpgsig-sha256");
    let parents: Vec<gix::ObjectId> = commit.parent_ids().map(|p| p.detach()).collect();
    let tree = commit.tree_id().map_err(|e| read_error(&e))?.detach();
    // Un merge est comparé à son premier parent (choix d'implémentation : ce que la branche
    // fusionnée apporte à celle qui reçoit) ; un commit racine, à l'arbre vide.
    let before = match parents.first() {
        Some(&parent) => Some(
            repo.find_commit(parent)
                .map_err(|e| read_error(&e))?
                .tree_id()
                .map_err(|e| read_error(&e))?
                .detach(),
        ),
        None => None,
    };
    let mut files = Vec::new();
    diff_trees(&repo, before, Some(tree), "", &mut files)?;
    rename::apply_renames(&mut files, &rename::commit_renames(path, id)?);
    files.sort_by(|a, b| a.path.cmp(&b.path));
    Ok(CommitDetailInfo {
        id: id.to_string(),
        message,
        author: author.name.to_string(),
        email: author.email.to_string(),
        timestamp: author.seconds(),
        signed,
        parents: parents.iter().map(|p| p.to_string()).collect(),
        files,
    })
}

/// Une entrée d'arbre : (est un dossier, empreinte, mode brut).
type Entry = (bool, gix::ObjectId, u16);

fn tree_entries(
    repo: &gix::Repository,
    id: Option<gix::ObjectId>,
) -> Result<std::collections::BTreeMap<String, Entry>, GitError> {
    let mut map = std::collections::BTreeMap::new();
    let Some(id) = id else { return Ok(map) };
    let tree = repo.find_tree(id).map_err(|e| read_error(&e))?;
    for entry in tree.iter() {
        let entry = entry.map_err(|e| read_error(&e))?;
        map.insert(
            entry.filename().to_string(),
            (
                entry.mode().is_tree(),
                entry.object_id(),
                entry.mode().value(),
            ),
        );
    }
    Ok(map)
}

/// Compare deux arbres (`None` : vide) en descendant dans les dossiers ; ne garde que les fichiers.
fn diff_trees(
    repo: &gix::Repository,
    before: Option<gix::ObjectId>,
    after: Option<gix::ObjectId>,
    prefix: &str,
    out: &mut Vec<FileChange>,
) -> Result<(), GitError> {
    let old = tree_entries(repo, before)?;
    let new = tree_entries(repo, after)?;
    let names: std::collections::BTreeSet<&String> = old.keys().chain(new.keys()).collect();
    for name in names {
        let path = format!("{prefix}{name}");
        match (old.get(name), new.get(name)) {
            (Some(&(true, a, _)), Some(&(true, b, _))) => {
                if a != b {
                    diff_trees(repo, Some(a), Some(b), &format!("{path}/"), out)?;
                }
            }
            (before, after) => {
                if let Some(&(is_tree, id, _)) = before {
                    if after.is_none_or(|&(t, ..)| t != is_tree) {
                        whole(repo, is_tree, id, &path, ChangeStatus::Deleted, out)?;
                    }
                }
                if let Some(&(is_tree, id, _)) = after {
                    if before.is_none_or(|&(t, ..)| t != is_tree) {
                        whole(repo, is_tree, id, &path, ChangeStatus::Added, out)?;
                    } else if before
                        .is_some_and(|&(_, a, mode)| a != id || mode != after.map_or(0, |e| e.2))
                    {
                        out.push(FileChange {
                            path,
                            status: ChangeStatus::Modified,
                            old_path: None,
                        });
                    }
                }
            }
        }
    }
    Ok(())
}

/// Un fichier entier (ou tous ceux d'un dossier) ajouté ou supprimé.
fn whole(
    repo: &gix::Repository,
    is_tree: bool,
    id: gix::ObjectId,
    path: &str,
    status: ChangeStatus,
    out: &mut Vec<FileChange>,
) -> Result<(), GitError> {
    if !is_tree {
        out.push(FileChange {
            path: path.to_string(),
            status,
            old_path: None,
        });
        return Ok(());
    }
    for (name, (child_is_tree, child, _)) in tree_entries(repo, Some(id))? {
        whole(
            repo,
            child_is_tree,
            child,
            &format!("{path}/{name}"),
            status,
            out,
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::process::Command;

    struct Fixture(PathBuf);

    impl Fixture {
        fn new(script: &str) -> Self {
            use std::sync::atomic::{AtomicU32, Ordering};
            static N: AtomicU32 = AtomicU32::new(0);
            let dir = std::env::temp_dir().join(format!(
                "octogit-git-test-{}-{}",
                std::process::id(),
                N.fetch_add(1, Ordering::SeqCst)
            ));
            let scripts = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures");
            let status = Command::new("sh")
                .arg(scripts.join(script))
                .arg(dir.join("repo"))
                .status()
                .expect("fixture script runs");
            assert!(status.success());
            Fixture(dir.join("repo"))
        }
    }

    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(self.0.parent().unwrap());
        }
    }

    #[test]
    fn reads_summaries_authors_and_dates_newest_first() {
        let fixture = Fixture::new("simple.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let got: Vec<(&str, &str, i64)> = commits
            .iter()
            .map(|c| (c.summary.as_str(), c.author.as_str(), c.timestamp))
            .collect();
        assert_eq!(
            got,
            vec![
                ("Fix parser bug", "Alice Martin", 1705060800),
                ("Add parser", "Bob Durand", 1704970800),
                ("Initial commit", "Alice Martin", 1704880800),
            ]
        );
        assert_eq!(commits[0].id.len(), 40);
    }

    #[test]
    fn explorer_l_historique_ca_18_message_search_reads_the_description_ignoring_case() {
        let fixture = Fixture::new("search.sh");
        let commits = read_commits(&fixture.0, 1000).unwrap();
        let id_of = |summary: &str| commits[by_summary(&commits, summary)].id.clone();
        // « NOTIFY » n'est que dans le corps du commit « Refactor watcher » ; les autres l'ont dans le résumé.
        assert_eq!(
            search_messages(&fixture.0, "notify", 1000).unwrap(),
            vec![
                id_of("Drop notify"),
                id_of("Tune notify debounce"),
                id_of("Refactor watcher"),
                id_of("Add notify watcher"),
            ]
        );
        assert_eq!(
            search_messages(&fixture.0, "the notify CRATE", 1000).unwrap(),
            vec![id_of("Refactor watcher")]
        );
        assert_eq!(
            search_messages(&fixture.0, "", 1000).unwrap(),
            Vec::<String>::new()
        );
        assert_eq!(
            search_messages(&fixture.0, "no such words", 1000).unwrap(),
            Vec::<String>::new()
        );
        // Même plage que le graphe : seuls les `limit` commits les plus récents sont lus.
        assert_eq!(
            search_messages(&fixture.0, "notify", 20).unwrap(),
            vec![id_of("Drop notify")]
        );
        assert!(matches!(
            search_messages(Path::new("/nonexistent"), "notify", 10),
            Err(GitError::NotARepository)
        ));
    }

    fn by_summary(commits: &[CommitInfo], summary: &str) -> usize {
        commits
            .iter()
            .position(|c| c.summary == summary)
            .unwrap_or_else(|| panic!("no commit {summary}"))
    }

    #[test]
    fn reads_the_parents_of_each_commit() {
        let fixture = Fixture::new("branches.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let merge = &commits[by_summary(&commits, "Merge feature/profiles")];
        assert_eq!(
            merge.parents,
            [
                commits[by_summary(&commits, "Main work")].id.clone(),
                commits[by_summary(&commits, "Add profiles")].id.clone()
            ]
        );
        assert!(commits[by_summary(&commits, "Initial commit")]
            .parents
            .is_empty());
    }

    #[test]
    fn lanes_of_the_branches_repository_split_and_rejoin_with_distinct_colors() {
        let fixture = Fixture::new("branches.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let rows = layout(&commits, None);
        assert_eq!(rows.len(), commits.len());
        let row = |summary: &str| &rows[by_summary(&commits, summary)];
        let (merge, main, feature, fix) = (
            row("Merge feature/profiles"),
            row("Main work"),
            row("Add profiles"),
            row("Fix parser bug"),
        );
        assert_eq!(
            (merge.lane, main.lane, feature.lane, fix.lane),
            (0, 0, 1, 0)
        );
        assert_ne!(
            main.color, feature.color,
            "neighbouring branches share a colour"
        );
        assert_eq!(merge.color, main.color);
        assert_eq!(fix.color, main.color);
        // Le merge ouvre une seconde lane vers « Add profiles » ; celle-ci rejoint la lane 0 en bas.
        let out = |r: &GraphRow| -> Vec<(usize, usize)> {
            r.edges
                .iter()
                .filter(|e| e.kind == EdgeKind::Out)
                .map(|e| (e.from, e.to))
                .collect()
        };
        assert_eq!(out(merge), [(0, 0), (0, 1)]);
        // Coude de création : la lane de la branche reste ouverte jusqu'au parent (« Fix parser
        // bug ») et ne le rejoint que sur la ligne de celui-ci.
        assert_eq!(out(feature), [(1, 1)]);
        assert!(fix.edges.iter().any(|e| e.kind == EdgeKind::In
            && e.from == 1
            && e.to == 0
            && e.color == feature.color));
        assert!(main
            .edges
            .iter()
            .any(|e| e.kind == EdgeKind::Through && e.from == 1 && e.color == feature.color));
        assert!(rows.iter().all(|r| r.color < LANE_COLORS));
    }

    #[test]
    fn merge_elbow_to_a_second_parent_awaited_elsewhere_takes_the_colour_of_that_lane() {
        let commit = |id: &str, parents: &[&str]| CommitInfo {
            id: id.into(),
            summary: id.into(),
            author: "A".into(),
            author_email: "a@example.com".into(),
            timestamp: 0,
            parents: parents.iter().map(|p| p.to_string()).collect(),
        };
        // X attend B sur la lane 0 ; le merge M (lane 1) a pour second parent B.
        let rows = layout(
            &[
                commit("x", &["b"]),
                commit("m", &["a", "b"]),
                commit("a", &["b"]),
                commit("b", &[]),
            ],
            None,
        );
        assert_eq!((rows[0].lane, rows[1].lane), (0, 1));
        assert_ne!(rows[0].color, rows[1].color);
        let elbow = rows[1]
            .edges
            .iter()
            .find(|e| e.kind == EdgeKind::Out && e.to == 0)
            .expect("elbow towards lane 0");
        assert_eq!(elbow.color, rows[0].color);
    }

    #[test]
    fn simple_history_stays_on_one_lane() {
        let fixture = Fixture::new("simple.sh");
        let rows = layout(&read_commits(&fixture.0, 100).unwrap(), None);
        assert!(rows.iter().all(|r| r.lane == 0 && r.color == rows[0].color));
    }

    fn graph_commit(id: &str, parents: &[&str]) -> CommitInfo {
        CommitInfo {
            id: id.into(),
            summary: id.into(),
            author: "A".into(),
            author_email: "a@example.com".into(),
            timestamp: 0,
            parents: parents.iter().map(|p| p.to_string()).collect(),
        }
    }

    fn lanes_of(rows: &[GraphRow]) -> Vec<usize> {
        rows.iter().map(|r| r.lane).collect()
    }

    #[test]
    fn explorer_l_historique_ca_39_wip_reserves_the_lane_of_the_current_branch_without_moving_any_lane(
    ) {
        // A, la courante (p1) et B en lanes 0, 1, 2 ; personne d'autre dans la lane 1.
        let commits = [
            graph_commit("a1", &["r"]),
            graph_commit("p1", &["r"]),
            graph_commit("b1", &["r"]),
            graph_commit("r", &[]),
        ];
        let clean = layout(&commits, None);
        assert_eq!(lanes_of(&clean), [0, 1, 2, 0]);
        let with_wip = layout(&commits, Some("p1"));
        assert_eq!(with_wip, clean);
    }

    #[test]
    fn explorer_l_historique_ca_39_branch_c_in_the_lane_of_the_current_branch_moves_to_the_next_free_lane(
    ) {
        // C (c2, c1) occupe la lane 1 au-dessus du dernier commit de la courante (p1).
        let commits = [
            graph_commit("a1", &["r"]),
            graph_commit("c2", &["c1"]),
            graph_commit("c1", &[]),
            graph_commit("p1", &["r"]),
            graph_commit("b1", &["r"]),
            graph_commit("r", &[]),
        ];
        let clean = layout(&commits, None);
        assert_eq!(lanes_of(&clean), [0, 1, 1, 1, 2, 0]);
        let with_wip = layout(&commits, Some("p1"));
        assert_eq!(lanes_of(&with_wip), [0, 2, 2, 1, 2, 0]);
        // Entre la ligne WIP et p1, la lane 1 ne porte ni nœud ni tronçon.
        for row in &with_wip[..3] {
            assert_ne!(row.lane, 1);
            assert!(row.edges.iter().all(|e| e.from != 1 && e.to != 1));
        }
        // Retour à l'arbre propre : chaque branche retrouve sa lane.
        assert_eq!(layout(&commits, None), clean);
    }

    /// Aucun nœud ni tronçon d'une autre branche dans `lane` sur les lignes `0..until`.
    fn assert_lane_empty_above(rows: &[GraphRow], lane: usize, until: usize) {
        for (i, row) in rows[..until].iter().enumerate() {
            assert_ne!(row.lane, lane, "node of row {i} in the reserved lane");
            assert!(
                row.edges.iter().all(|e| e.from != lane && e.to != lane),
                "edge of row {i} in the reserved lane"
            );
        }
    }

    #[test]
    fn explorer_l_historique_ca_39_head_keeps_its_lane_when_a_descendant_branch_waits_above_it() {
        // o2 -> o1 -> p1 : une branche au-dessus descend du dernier commit de la courante (p1).
        let commits = [
            graph_commit("o2", &["o1"]),
            graph_commit("o1", &["p1"]),
            graph_commit("p1", &["r"]),
            graph_commit("r", &[]),
        ];
        let clean = layout(&commits, None);
        assert_eq!(lanes_of(&clean), [0, 0, 0, 0]);
        let with_wip = layout(&commits, Some("p1"));
        assert_eq!(with_wip[2].lane, clean[2].lane);
        assert_eq!(with_wip[3].lane, clean[3].lane);
        assert_lane_empty_above(&with_wip, clean[2].lane, 2);
    }

    #[test]
    fn explorer_l_historique_ca_39_head_keeps_its_lane_when_a_merge_above_has_it_as_second_parent()
    {
        // m(a1, p1) : le second parent du merge est le dernier commit de la courante.
        let commits = [
            graph_commit("m", &["a1", "p1"]),
            graph_commit("a1", &["r"]),
            graph_commit("p1", &["r"]),
            graph_commit("r", &[]),
        ];
        let clean = layout(&commits, None);
        assert_eq!(clean[2].lane, 1);
        let with_wip = layout(&commits, Some("p1"));
        assert_eq!(with_wip[2].lane, clean[2].lane);
        assert_lane_empty_above(&with_wip, clean[2].lane, 2);
    }

    #[test]
    fn explorer_l_historique_ca_39_wip_head_absent_from_the_commits_changes_nothing() {
        let commits = [graph_commit("a1", &["r"]), graph_commit("r", &[])];
        assert_eq!(layout(&commits, Some("zzz")), layout(&commits, None));
    }

    #[test]
    fn explorer_l_historique_ca_54_wip_reservation_can_push_a_branch_to_the_right_of_every_lane() {
        // Sans WIP, tout tient en 2 lanes ; avec WIP, c2 / c1 passent en lane 2.
        let commits = [
            graph_commit("a1", &["r"]),
            graph_commit("c2", &["c1"]),
            graph_commit("c1", &[]),
            graph_commit("p1", &["r"]),
            graph_commit("r", &[]),
        ];
        let width = |rows: &[GraphRow]| rows.iter().map(|r| r.lane).max().unwrap();
        assert_eq!(width(&layout(&commits, None)), 1);
        assert_eq!(width(&layout(&commits, Some("p1"))), 2);
    }

    #[test]
    fn performance_layout_with_wip_of_10000_commits_stays_under_one_second() {
        // Historique de 10 000 commits : lane principale c{i}, avec toutes les 10 lignes une branche
        // de deux commits (b{i}a, b{i}b) greffée sur la lane principale et mergée 3 commits plus haut.
        let mut commits = Vec::new();
        for i in 0..10_000 {
            let next = format!("c{}", i + 1);
            let branch = format!("b{}a", i + 3);
            let mut parents: Vec<&str> = if i == 9_999 {
                vec![]
            } else {
                vec![next.as_str()]
            };
            if i % 10 == 0 && i + 3 < 9_999 {
                // merge : second parent = tête de la branche, qui descend de c{i+3}.
                parents.push(branch.as_str());
                commits.push(graph_commit(&format!("c{i}"), &parents));
                continue;
            }
            if i >= 3 && (i - 3) % 10 == 0 {
                // commits de la branche, insérés avant le commit principal (plus récent d'abord).
                let tail = format!("b{i}b");
                commits.push(graph_commit(&format!("b{i}a"), &[tail.as_str()]));
                commits.push(graph_commit(&tail, &[next.as_str()]));
            }
            commits.push(graph_commit(&format!("c{i}"), &parents));
        }
        let started = std::time::Instant::now();
        let rows = layout(&commits, Some("c5000"));
        assert!(started.elapsed() < std::time::Duration::from_secs(1));
        assert_eq!(rows.len(), commits.len());
        assert!(
            rows.iter().any(|r| r.lane > 0),
            "branches use parallel lanes"
        );
    }

    #[test]
    fn respects_the_limit() {
        let fixture = Fixture::new("simple.sh");
        let commits = read_commits(&fixture.0, 2).unwrap();
        assert_eq!(commits.len(), 2);
        assert_eq!(commits[0].summary, "Fix parser bug");
    }

    #[test]
    fn repository_without_commit_gives_empty_list() {
        let fixture = Fixture::new("empty.sh");
        assert_eq!(read_commits(&fixture.0, 100).unwrap(), vec![]);
    }

    fn commit_id(commits: &[CommitInfo], summary: &str) -> String {
        commits[by_summary(commits, summary)].id.clone()
    }

    fn find<'a>(refs: &'a [RefInfo], kind: RefKind, name: &str) -> &'a RefInfo {
        refs.iter()
            .find(|r| r.kind == kind && r.name == name)
            .unwrap_or_else(|| panic!("no {kind:?} {name}"))
    }

    #[test]
    fn explorer_l_historique_ca_7_reads_branches_origin_tags_and_stashes_with_their_commit() {
        let fixture = Fixture::new("refs.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let refs = read_refs(&fixture.0).unwrap();
        let mut got: Vec<(RefKind, &str)> =
            refs.iter().map(|r| (r.kind, r.name.as_str())).collect();
        got.sort_by_key(|(k, n)| (*k as u8, *n));
        assert_eq!(
            got,
            [
                (RefKind::Branch, "develop"),
                (RefKind::Branch, "feature/profiles"),
                (RefKind::Branch, "main"),
                (RefKind::Remote, "origin/develop"),
                (RefKind::Remote, "origin/feature/profiles"),
                (RefKind::Remote, "origin/main"),
                (RefKind::Remote, "origin/spike/gix"),
                (RefKind::Tag, "v1.0.0"),
                (RefKind::Tag, "v1.1.0"),
                (RefKind::Stash, "stash@{0}"),
            ]
        );
        let target = |kind, name| find(&refs, kind, name).target.clone();
        assert_eq!(
            target(RefKind::Branch, "develop"),
            commit_id(&commits, "Signed work")
        );
        assert_eq!(
            target(RefKind::Branch, "main"),
            commit_id(&commits, "Merge feature/profiles")
        );
        assert_eq!(
            target(RefKind::Remote, "origin/develop"),
            commit_id(&commits, "Remote three")
        );
        // Branche jamais récupérée en local : son commit est quand même dans le graphe.
        assert_eq!(
            target(RefKind::Remote, "origin/spike/gix"),
            commit_id(&commits, "Spike gix")
        );
        // Tag léger et tag annoté désignent le commit, pas l'objet tag.
        assert_eq!(
            target(RefKind::Tag, "v1.0.0"),
            commit_id(&commits, "Fix parser bug")
        );
        assert_eq!(
            target(RefKind::Tag, "v1.1.0"),
            commit_id(&commits, "Merge feature/profiles")
        );
        let stash = target(RefKind::Stash, "stash@{0}");
        assert!(commits.iter().any(|c| c.id == stash), "stash has a node");
        assert!(find(&refs, RefKind::Branch, "develop").current);
        assert!(!find(&refs, RefKind::Branch, "main").current);
    }

    #[test]
    fn explorer_l_historique_ca_7_the_graph_walks_every_ref_without_the_stash_internals() {
        let fixture = Fixture::new("refs.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let summaries: Vec<&str> = commits.iter().map(|c| c.summary.as_str()).collect();
        for expected in ["Spike gix", "Remote one", "Add profiles", "Main work"] {
            assert!(summaries.contains(&expected), "{expected} missing");
        }
        // Le commit d'index du stash n'est pas un nœud ; le stash n'a que son premier parent.
        assert!(!summaries.iter().any(|s| s.starts_with("index on")));
        let refs = read_refs(&fixture.0).unwrap();
        let stash = &commits[commits
            .iter()
            .position(|c| c.id == find(&refs, RefKind::Stash, "stash@{0}").target)
            .unwrap()];
        assert_eq!(stash.parents, [commit_id(&commits, "Signed work")]);
        // Chaque parent cité est dans la liste : aucune lane ne reste ouverte dans le vide.
        let ids: std::collections::HashSet<&str> = commits.iter().map(|c| c.id.as_str()).collect();
        assert!(commits
            .iter()
            .all(|c| c.parents.iter().all(|p| ids.contains(p.as_str()))));
        assert_eq!(
            commits.len(),
            ids.len(),
            "a commit is listed once, however many refs reach it"
        );
        assert_eq!(read_commits(&fixture.0, 5).unwrap().len(), 5);
    }

    #[test]
    fn explorer_l_historique_ca_7_a_ref_beyond_the_commit_limit_is_read_but_has_no_node() {
        let fixture = Fixture::new("refs.sh");
        let all = read_commits(&fixture.0, 100).unwrap();
        let commits = read_commits(&fixture.0, 3).unwrap();
        assert_eq!(commits.len(), 3);
        let refs = read_refs(&fixture.0).unwrap();
        assert_eq!(refs.len(), 10, "every ref is still read");
        let ids: std::collections::HashSet<&str> = commits.iter().map(|c| c.id.as_str()).collect();
        let without_node: Vec<&str> = refs
            .iter()
            .filter(|r| !ids.contains(r.target.as_str()))
            .map(|r| r.name.as_str())
            .collect();
        assert!(!without_node.is_empty(), "the limit cuts some ref off");
        assert!(refs.iter().all(|r| all.iter().any(|c| c.id == r.target)));
        // Le graphe tronqué se calcule sans erreur : un parent hors limite ne casse rien.
        assert_eq!(layout(&commits, None).len(), 3);
    }

    #[test]
    fn explorer_l_historique_ca_10_current_branch_is_ahead_2_and_behind_3_of_its_origin_branch() {
        let fixture = Fixture::new("refs.sh");
        let refs = read_refs(&fixture.0).unwrap();
        let develop = find(&refs, RefKind::Branch, "develop");
        assert_eq!(develop.upstream.as_deref(), Some("origin/develop"));
        assert_eq!((develop.ahead, develop.behind), (2, 3));
        let main = find(&refs, RefKind::Branch, "main");
        assert_eq!((main.ahead, main.behind), (0, 0));
        assert_eq!(main.upstream.as_deref(), Some("origin/main"));
    }

    #[test]
    fn explorer_l_historique_ca_10_a_branch_without_tracking_has_no_counters() {
        let fixture = Fixture::new("simple.sh");
        let refs = read_refs(&fixture.0).unwrap();
        let main = find(&refs, RefKind::Branch, "main");
        assert_eq!(
            (main.upstream.clone(), main.ahead, main.behind),
            (None, 0, 0)
        );
    }

    fn files(detail: &CommitDetailInfo) -> Vec<(&str, ChangeStatus)> {
        detail
            .files
            .iter()
            .map(|f| (f.path.as_str(), f.status))
            .collect()
    }

    #[test]
    fn explorer_l_historique_ca_24_detail_has_message_author_date_sha_signature_and_files() {
        let fixture = Fixture::new("refs.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let id = commit_id(&commits, "Rework files");
        let detail = read_commit_detail(&fixture.0, &id).unwrap();
        assert_eq!(detail.id, id);
        assert_eq!(detail.message, "Rework files\n");
        assert_eq!(detail.author, "Alice Martin");
        assert_eq!(detail.email, "alice@example.com");
        assert_eq!(detail.timestamp, 1705482000);
        assert!(!detail.signed);
        assert_eq!(detail.parents.len(), 1);
        assert_eq!(
            files(&detail),
            [
                ("file.txt", ChangeStatus::Modified),
                ("main.txt", ChangeStatus::Deleted),
                ("new.txt", ChangeStatus::Added),
            ]
        );
    }

    #[test]
    fn explorer_l_historique_ca_24_a_commit_with_a_gpgsig_header_is_signed_without_checking_it() {
        let fixture = Fixture::new("refs.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let detail = read_commit_detail(&fixture.0, &commit_id(&commits, "Signed work")).unwrap();
        assert!(detail.signed);
        assert!(detail.files.is_empty());
    }

    #[test]
    fn explorer_l_historique_ca_24_the_root_commit_lists_its_files_as_added() {
        let fixture = Fixture::new("simple.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let detail =
            read_commit_detail(&fixture.0, &commit_id(&commits, "Initial commit")).unwrap();
        assert!(detail.parents.is_empty());
        assert_eq!(files(&detail), [("file.txt", ChangeStatus::Added)]);
    }

    #[test]
    fn explorer_l_historique_ca_25_a_merge_lists_two_parents_and_files_against_the_first() {
        let fixture = Fixture::new("refs.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let detail =
            read_commit_detail(&fixture.0, &commit_id(&commits, "Merge feature/profiles")).unwrap();
        assert_eq!(detail.parents.len(), 2);
        // Par rapport à « Main work » (premier parent) : ce que la branche apporte.
        assert_eq!(files(&detail), [("file.txt", ChangeStatus::Modified)]);
    }

    fn rework_diff(fixture: &Fixture, file: &str) -> Result<FileDiff, GitError> {
        let commits = read_commits(&fixture.0, 100).unwrap();
        read_file_diff(
            &fixture.0,
            &commit_id(&commits, "Rework notes and logo"),
            file,
        )
    }

    fn text_lines(diff: &FileDiff) -> Vec<(DiffLineKind, Option<u32>, Option<u32>, &str)> {
        match &diff.content {
            FileDiffContent::Text(lines) => lines
                .iter()
                .map(|l| (l.kind, l.old_number, l.new_number, l.text.as_str()))
                .collect(),
            other => panic!("expected text, got {other:?}"),
        }
    }

    #[test]
    fn explorer_l_historique_ca_26_a_modified_file_diffs_its_lines_before_and_after() {
        let fixture = Fixture::new("diff.sh");
        let diff = rework_diff(&fixture, "notes.txt").unwrap();
        assert_eq!(diff.path, "notes.txt");
        assert_eq!(diff.status, ChangeStatus::Modified);
        use DiffLineKind::{Added, Context, Removed};
        assert_eq!(
            text_lines(&diff),
            [
                (Context, Some(1), Some(1), "one"),
                (Removed, Some(2), None, "two"),
                (Added, None, Some(2), "TWO"),
                (Context, Some(3), Some(3), "three"),
                (Removed, Some(4), None, "four"),
                (Context, Some(5), Some(4), "five"),
                (Added, None, Some(5), "six"),
            ]
        );
    }

    #[test]
    fn explorer_l_historique_ca_28_an_added_file_has_only_its_after_side() {
        let fixture = Fixture::new("diff.sh");
        let diff = rework_diff(&fixture, "added.txt").unwrap();
        assert_eq!(diff.status, ChangeStatus::Added);
        use DiffLineKind::Added;
        assert_eq!(
            text_lines(&diff),
            [
                (Added, None, Some(1), "alpha"),
                (Added, None, Some(2), "beta")
            ]
        );
    }

    #[test]
    fn explorer_l_historique_ca_28_a_deleted_file_has_only_its_before_side() {
        let fixture = Fixture::new("diff.sh");
        let diff = rework_diff(&fixture, "gone.txt").unwrap();
        assert_eq!(diff.status, ChangeStatus::Deleted);
        use DiffLineKind::Removed;
        assert_eq!(
            text_lines(&diff),
            [
                (Removed, Some(1), None, "old"),
                (Removed, Some(2), None, "stuff")
            ]
        );
    }

    #[test]
    fn explorer_l_historique_ca_28_a_binary_file_has_sizes_and_no_content() {
        let fixture = Fixture::new("diff.sh");
        let diff = rework_diff(&fixture, "logo.bin").unwrap();
        assert_eq!(diff.status, ChangeStatus::Modified);
        assert_eq!(
            diff.content,
            FileDiffContent::Binary {
                old_size: Some(7),
                new_size: Some(11)
            }
        );
    }

    #[test]
    fn explorer_l_historique_ca_26_the_root_commit_diffs_against_an_empty_tree_and_unknown_files_fail(
    ) {
        let fixture = Fixture::new("diff.sh");
        let commits = read_commits(&fixture.0, 100).unwrap();
        let root = commit_id(&commits, "Add notes and logo");
        let diff = read_file_diff(&fixture.0, &root, "gone.txt").unwrap();
        assert_eq!(diff.status, ChangeStatus::Added);
        let binary = read_file_diff(&fixture.0, &root, "logo.bin").unwrap();
        assert_eq!(
            binary.content,
            FileDiffContent::Binary {
                old_size: None,
                new_size: Some(7)
            }
        );
        assert!(matches!(
            rework_diff(&fixture, "missing.txt"),
            Err(GitError::Read(_))
        ));
    }

    #[test]
    fn unknown_commit_is_a_read_error() {
        let fixture = Fixture::new("simple.sh");
        let result = read_commit_detail(&fixture.0, &"0".repeat(40));
        assert!(matches!(result, Err(GitError::Read(_))));
    }

    /// Liste triée de tous les fichiers et dossiers sous `dir`, avec leur contenu.
    fn snapshot(dir: &Path) -> Vec<(String, Option<Vec<u8>>)> {
        let mut out = Vec::new();
        let mut stack = vec![dir.to_path_buf()];
        while let Some(current) = stack.pop() {
            for entry in std::fs::read_dir(&current).unwrap() {
                let path = entry.unwrap().path();
                let rel = path
                    .strip_prefix(dir)
                    .unwrap()
                    .to_string_lossy()
                    .into_owned();
                if path.is_dir() {
                    out.push((rel, None));
                    stack.push(path);
                } else {
                    out.push((rel, Some(std::fs::read(&path).unwrap())));
                }
            }
        }
        out.sort();
        out
    }

    #[test]
    fn detects_a_real_repository() {
        let fixture = Fixture::new("simple.sh");
        assert!(is_repository(&fixture.0));
    }

    #[test]
    fn plain_folder_and_missing_folder_are_not_repositories() {
        let dir = std::env::temp_dir().join(format!("octogit-git-plain-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("sub")).unwrap();
        std::fs::write(dir.join("notes.txt"), "hello").unwrap();
        let before = snapshot(&dir);
        let plain = is_repository(&dir);
        let missing = is_repository(&dir.join("missing"));
        let after = snapshot(&dir);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(!plain);
        assert!(!missing);
        assert_eq!(before, after, "detection must not write in the folder");
    }

    #[test]
    fn detection_writes_nothing_in_a_repository() {
        let fixture = Fixture::new("simple.sh");
        let before = snapshot(&fixture.0);
        assert!(is_repository(&fixture.0));
        assert_eq!(before, snapshot(&fixture.0));
    }

    #[test]
    fn subfolder_of_a_repository_is_not_a_repository_root() {
        let fixture = Fixture::new("simple.sh");
        let sub = fixture.0.join("sub");
        std::fs::create_dir_all(&sub).unwrap();
        assert!(!is_repository(&sub));
    }

    #[test]
    fn folder_that_is_not_a_repository_is_an_error() {
        let dir = std::env::temp_dir().join(format!("octogit-git-notrepo-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let result = read_commits(&dir, 10);
        let _ = std::fs::remove_dir_all(&dir);
        assert!(matches!(result, Err(GitError::NotARepository)));
    }
}
