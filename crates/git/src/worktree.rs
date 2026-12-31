//! Worktrees d'un dépôt : lecture avec `gix` et les fichiers de `.git/worktrees/`, suppression par le binaire `git`.
//! Une entrée illisible ou un dossier disparu n'empêche jamais de lire le reste du dépôt.

use std::collections::HashSet;
use std::fmt;
use std::path::{Component, Path, PathBuf};
use std::time::Duration;

use crate::branch::unmerged_commits;
use crate::fetch::{fetch_with, FetchError};
use crate::operation::has_operation;
use crate::working_tree::read_with_repositories;
use crate::GitError;

/// Délai d'une suppression : un dossier plein de dépendances et de fichiers compilés prend du temps, et tuer `git` en
/// cours de route en laisserait la moitié.
const DELETE_TIMEOUT: Duration = Duration::from_secs(600);

/// Un worktree du dépôt, principal ou lié.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Worktree {
    /// Nom du dossier.
    pub name: String,
    pub path: PathBuf,
    /// Branche courante du worktree ; `None` : HEAD détachée (ou illisible).
    pub branch: Option<String>,
    /// Commit que désigne sa HEAD ; `None` : branche sans commit, HEAD ou commit illisible.
    pub head: Option<String>,
    /// Worktree principal (celui qui porte le dossier `.git`).
    pub main: bool,
    /// Worktree de `path`, le dossier donné à `read_worktrees`.
    pub current: bool,
    /// Son dossier a disparu : il ne s'ouvre pas.
    pub missing: bool,
    /// Verrouillé (`git worktree lock`) : il ne se supprime pas.
    pub locked: bool,
    /// Merge, rebase, cherry-pick ou revert en cours dans son dossier ; jamais quand il a disparu.
    pub operation: bool,
}

/// `path` sans `.` ni `..` : Git écrit des chemins relatifs (`commondir`, `gitdir`) dans ses dossiers.
fn normalized(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for part in path.components() {
        match part {
            Component::ParentDir => {
                out.pop();
            }
            Component::CurDir => {}
            other => out.push(other),
        }
    }
    out
}

fn is_linked(repo: &gix::Repository) -> bool {
    normalized(repo.git_dir()) != normalized(repo.common_dir())
}

/// Dossier du worktree principal ; `None` pour un dépôt bare, qui n'en a pas.
fn main_path(repo: &gix::Repository, opened: &Path) -> Option<PathBuf> {
    if !is_linked(repo) {
        return repo.workdir().map(|_| opened.to_path_buf());
    }
    let main = gix::open(normalized(repo.common_dir())).ok()?;
    main.workdir().map(normalized)
}

/// Dossier du worktree principal du dépôt de `path` : `path` lui-même si ce n'est pas un worktree lié ; `None` si
/// le dépôt est bare ou illisible.
pub fn main_worktree(path: &Path) -> Option<PathBuf> {
    main_path(&gix::open(path).ok()?, path)
}

/// Le dossier qui identifie le dépôt de `path`, le même pour tous ses worktrees : le worktree principal, ou le dossier
/// du dépôt bare. `path` lui-même si ce n'est pas un worktree lié. Ne lit rien de plus que `.git` dans ce cas courant.
pub fn repository_root(path: &Path) -> PathBuf {
    if !path.join(".git").is_file() {
        return path.to_path_buf();
    }
    match gix::open(path) {
        Ok(repo) if is_linked(&repo) => {
            main_path(&repo, path).unwrap_or_else(|| normalized(repo.common_dir()))
        }
        _ => path.to_path_buf(),
    }
}

/// `.git/config`, `.git/worktrees/`… partagés par tous les worktrees, et le dossier Git propre à `path` (son index, sa
/// HEAD) : les mêmes pour le worktree principal.
pub(crate) struct GitDirs {
    pub common: PathBuf,
    pub own: PathBuf,
}

pub(crate) fn git_dirs(path: &Path) -> Result<GitDirs, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    Ok(GitDirs {
        common: normalized(repo.common_dir()),
        own: normalized(repo.git_dir()),
    })
}

/// Le dépôt de `path` n'est plus là : dossier supprimé ou déplacé, ou worktree lié dont Git a retiré l'entrée. Un dépôt
/// présent mais illisible (`.git/config` mal écrit…) n'est pas « disparu ».
pub fn is_gone(path: &Path) -> bool {
    let dot_git = path.join(".git");
    if dot_git.is_dir() {
        return false;
    }
    match std::fs::read_to_string(&dot_git) {
        Ok(content) => content
            .strip_prefix("gitdir:")
            .is_some_and(|dir| !normalized(&path.join(dir.trim())).is_dir()),
        // Ni dossier ni fichier `.git` : seul un dépôt bare est encore là.
        Err(_) => !dot_git.exists() && gix::open(path).is_err(),
    }
}

/// Branche et commit de la HEAD de `git_dir`, lus sans ouvrir le worktree : son dossier peut avoir disparu.
fn read_head(repo: &gix::Repository, git_dir: &Path) -> (Option<String>, Option<gix::ObjectId>) {
    let Ok(content) = std::fs::read_to_string(git_dir.join("HEAD")) else {
        return (None, None);
    };
    let content = content.trim();
    if let Some(full) = content.strip_prefix("ref:") {
        let full = full.trim();
        let commit = repo
            .try_find_reference(full)
            .ok()
            .flatten()
            .and_then(|mut found| found.peel_to_commit().ok())
            .map(|commit| commit.id);
        return (full.strip_prefix("refs/heads/").map(str::to_string), commit);
    }
    let commit = gix::ObjectId::from_hex(content.as_bytes())
        .ok()
        .filter(|id| repo.find_commit(*id).is_ok());
    (None, commit)
}

/// Dossier d'un worktree lié, d'après le fichier `gitdir` de son entrée (`<dossier>/.git`, absolu ou relatif à elle).
fn linked_path(entry: &Path) -> Option<PathBuf> {
    let content = std::fs::read_to_string(entry.join("gitdir")).ok()?;
    let dot_git = normalized(&entry.join(content.trim_end_matches(['\n', '\r'])));
    dot_git.parent().map(Path::to_path_buf)
}

fn same_folder(a: &Path, b: &Path) -> bool {
    a == b || matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

fn list(repo: &gix::Repository, opened: &Path) -> Vec<Worktree> {
    let common = normalized(repo.common_dir());
    let build = |path: PathBuf, git_dir: &Path, main: bool| {
        let (branch, head) = read_head(repo, git_dir);
        let current = same_folder(&path, opened);
        // Le worktree ouvert garde le chemin sous lequel il l'a été.
        let path = if current { opened.to_path_buf() } else { path };
        let missing = if main {
            !path.is_dir()
        } else {
            !path.join(".git").exists()
        };
        Worktree {
            name: path.file_name().map_or_else(
                || path.to_string_lossy().into_owned(),
                |n| n.to_string_lossy().into_owned(),
            ),
            branch,
            head: head.map(|id| id.to_string()),
            main,
            current,
            missing,
            locked: !main && git_dir.join("locked").exists(),
            operation: !missing && has_operation(git_dir),
            path,
        }
    };
    let mut found: Vec<Worktree> = main_path(repo, opened)
        .map(|path| build(path, &common, true))
        .into_iter()
        .collect();
    for proxy in repo.worktrees().unwrap_or_default() {
        let entry = normalized(proxy.git_dir());
        if let Some(path) = linked_path(&entry) {
            found.push(build(path, &entry, false));
        }
    }
    found
}

/// Worktrees du dépôt de `path` : le principal d'abord (sauf dépôt bare), puis les liés, y compris ceux dont le dossier
/// a disparu.
pub fn read_worktrees(path: &Path) -> Result<Vec<Worktree>, GitError> {
    let repo = gix::open(path).map_err(|_| GitError::NotARepository)?;
    Ok(list(&repo, path))
}

/// Commits des worktrees en HEAD détachée : aucune ref ne les porte forcément, le graphe les parcourt quand même.
pub(crate) fn detached_heads(repo: &gix::Repository) -> Vec<gix::ObjectId> {
    let linked = repo.worktrees().unwrap_or_default();
    if linked.is_empty() {
        return Vec::new();
    }
    std::iter::once(normalized(repo.common_dir()))
        .chain(linked.iter().map(|proxy| proxy.git_dir().to_path_buf()))
        .filter_map(|git_dir| match read_head(repo, &git_dir) {
            (None, commit) => commit,
            _ => None,
        })
        .collect()
}

/// Commit que désigne la HEAD de `path`, détachée ou non ; `None` sans commit.
pub fn head_commit(path: &Path) -> Option<String> {
    let repo = gix::open(path).ok()?;
    let id = repo.head_commit().ok()?.id;
    Some(id.to_string())
}

/// Nom du worktree, autre que celui de `path`, dont `branch` est la branche courante : Git n'en admet qu'un, son
/// checkout et sa suppression sont refusés ailleurs, même si le dossier de ce worktree a disparu.
pub fn worktree_using(path: &Path, branch: &str) -> Result<Option<String>, GitError> {
    Ok(read_worktrees(path)?
        .into_iter()
        .find(|w| !w.current && w.branch.as_deref() == Some(branch))
        .map(|w| w.name))
}

/// Pourquoi un worktree n'est pas supprimé.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum DeleteWorktreeError {
    /// Aucun worktree du dépôt à ce chemin.
    NotFound(PathBuf),
    Main,
    Current,
    Locked,
    /// Une opération est en cours dans son dossier.
    Operation,
    /// Son dossier contient celui d'un autre worktree, qui partirait avec lui.
    Contains {
        name: String,
        inner: String,
    },
    Read(String),
    Spawn(String),
    /// Git a refusé ou échoué ; `output` est sa sortie brute.
    Failed {
        output: String,
    },
    /// Git a retiré l'entrée du worktree sans pouvoir effacer tout son dossier (fichier tenu ouvert, droits) : ce qui
    /// en reste n'est plus un worktree, seule une suppression à la main le retire. `output` est sa sortie brute.
    FolderLeft {
        output: String,
    },
    TimedOut,
}

impl fmt::Display for DeleteWorktreeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            DeleteWorktreeError::NotFound(path) => {
                write!(f, "Worktree not found: {}", path.display())
            }
            DeleteWorktreeError::Main => write!(f, "Main worktree cannot be deleted."),
            DeleteWorktreeError::Current => write!(f, "Current worktree cannot be deleted."),
            DeleteWorktreeError::Locked => write!(f, "Worktree is locked."),
            DeleteWorktreeError::Operation => write!(f, "Operation in progress."),
            DeleteWorktreeError::Contains { name, inner } => {
                write!(f, "Worktree {name} contains worktree {inner}.")
            }
            DeleteWorktreeError::Read(_) => write!(f, "Could not read the worktree."),
            DeleteWorktreeError::Spawn(_) => write!(f, "Git could not run."),
            DeleteWorktreeError::Failed { output } => {
                write!(f, "git worktree remove failed: {}", output.trim())
            }
            DeleteWorktreeError::FolderLeft { output } => write!(
                f,
                "Worktree removed, but its folder could not be fully deleted: {}",
                output.trim()
            ),
            DeleteWorktreeError::TimedOut => write!(f, "Worktree deletion timed out."),
        }
    }
}

impl std::error::Error for DeleteWorktreeError {}

/// Worktree `target` du dépôt de `path`, s'il peut être supprimé.
fn deletable(path: &Path, target: &Path) -> Result<Worktree, DeleteWorktreeError> {
    let worktrees = read_worktrees(path).map_err(|e| DeleteWorktreeError::Read(e.to_string()))?;
    let Some(found) = worktrees.iter().find(|w| w.path == target) else {
        return Err(DeleteWorktreeError::NotFound(target.to_path_buf()));
    };
    if found.main {
        return Err(DeleteWorktreeError::Main);
    }
    if found.current {
        return Err(DeleteWorktreeError::Current);
    }
    if found.locked {
        return Err(DeleteWorktreeError::Locked);
    }
    if found.operation {
        return Err(DeleteWorktreeError::Operation);
    }
    // Git ne le vérifie pas : il supprimerait l'autre worktree et ses modifications sans rien dire.
    let real = |path: &Path| path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    let folder = real(target);
    if let Some(inner) = worktrees
        .iter()
        .find(|w| w.path != target && !w.missing && real(&w.path).starts_with(&folder))
    {
        return Err(DeleteWorktreeError::Contains {
            name: found.name.clone(),
            inner: inner.name.clone(),
        });
    }
    Ok(found.clone())
}

/// Ce que la suppression d'un worktree fera perdre, lu sans rien écrire.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WorktreeDeletion {
    pub worktree: Worktree,
    /// Branche à proposer à la suppression ; `None` : HEAD détachée, ou branche sans commit (elle n'existe pas).
    pub branch: Option<String>,
    /// Commits de `branch` portés par aucune autre branche locale ou distante.
    pub unmerged: u32,
    /// Fichiers modifiés, indexés ou non suivis, chacun compté une fois ; un dépôt Git imbriqué non suivi compte pour un.
    pub uncommitted: u32,
}

/// Lit ce que « Delete worktree » de `target` (son chemin dans `read_worktrees`) fera perdre.
pub fn plan_delete_worktree(
    path: &Path,
    target: &Path,
) -> Result<WorktreeDeletion, DeleteWorktreeError> {
    let worktree = deletable(path, target)?;
    let uncommitted = if worktree.missing {
        0
    } else {
        let (tree, repositories) =
            read_with_repositories(target).map_err(|e| DeleteWorktreeError::Read(e.to_string()))?;
        let files: HashSet<&str> = tree
            .staged
            .iter()
            .chain(&tree.unstaged)
            .map(|f| f.path.as_str())
            .collect();
        files.len() as u32 + repositories
    };
    let branch = worktree.branch.clone().filter(|_| worktree.head.is_some());
    let unmerged = match &branch {
        Some(name) => {
            unmerged_commits(path, name).map_err(|e| DeleteWorktreeError::Read(e.to_string()))?
        }
        None => 0,
    };
    Ok(WorktreeDeletion {
        worktree,
        branch,
        unmerged,
        uncommitted,
    })
}

/// Supprime le worktree `target` : son dossier, modifications et fichiers ignorés compris, et son entrée ; son entrée
/// seule si le dossier a disparu. `git worktree remove`, jamais `prune`, qui nettoierait aussi les autres. Sa branche
/// reste.
pub fn delete_worktree(path: &Path, target: &Path) -> Result<(), DeleteWorktreeError> {
    deletable(path, target)?;
    let folder = target.to_string_lossy();
    fetch_with(
        path,
        DELETE_TIMEOUT,
        &["worktree", "remove", "--force", &folder],
    )
    .map(|_| ())
    .map_err(|e| match e {
        FetchError::Spawn(message) => DeleteWorktreeError::Spawn(message),
        // L'effacement du dossier échoué, Git retire quand même l'entrée : seule une relecture dit ce qui reste.
        FetchError::Failed { output } if target.exists() && !is_listed(path, target) => {
            DeleteWorktreeError::FolderLeft { output }
        }
        FetchError::Failed { output } => DeleteWorktreeError::Failed { output },
        FetchError::TimedOut { .. } => DeleteWorktreeError::TimedOut,
    })
}

/// Vrai si `target` est encore un worktree du dépôt de `path`, ou si la liste est illisible.
fn is_listed(path: &Path, target: &Path) -> bool {
    read_worktrees(path).map_or(true, |found| found.iter().any(|w| w.path == target))
}

/// Ce qui, dans la liste des worktrees, doit la faire relire : un worktree ajouté, retiré, disparu, ou un autre que celui
/// de `path` qui change de branche, de commit détaché, de verrou ou d'opération en cours. Les gestes faits dans `path`
/// n'y comptent pas.
pub(crate) type Snapshot = Vec<Worktree>;

pub(crate) fn snapshot(path: &Path) -> Option<Snapshot> {
    let worktrees = read_worktrees(path).ok()?;
    Some(
        worktrees
            .into_iter()
            .map(|mut w| {
                if w.current {
                    w.branch = None;
                    w.operation = false;
                }
                if w.current || w.branch.is_some() {
                    w.head = None;
                }
                w
            })
            .collect(),
    )
}

/// Dossiers de Git à surveiller en plus de `path` : ceux d'un worktree lié sont hors de lui. Vide pour un dépôt dont le
/// `.git` est dans `path`. Le booléen : avec les sous-dossiers.
pub(crate) fn outside_dirs(path: &Path, dirs: &GitDirs) -> Vec<(PathBuf, bool)> {
    let inside = path.join(".git").is_dir();
    if inside {
        return Vec::new();
    }
    let worktrees = dirs.common.join("worktrees");
    let mut out = vec![
        (dirs.common.clone(), false),
        (dirs.common.join("refs"), true),
    ];
    if worktrees.is_dir() {
        out.push((worktrees.clone(), true));
    }
    if dirs.own != dirs.common && !dirs.own.starts_with(&worktrees) {
        out.push((dirs.own.clone(), true));
    }
    out
}
