//! Worktrees d'un dépôt : lecture seule avec `gix` et les fichiers de `.git/worktrees/`. Une entrée illisible ou un
//! dossier disparu n'empêche jamais de lire le reste du dépôt.

use std::path::{Component, Path, PathBuf};

use crate::GitError;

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
        Worktree {
            name: path.file_name().map_or_else(
                || path.to_string_lossy().into_owned(),
                |n| n.to_string_lossy().into_owned(),
            ),
            branch,
            head: head.map(|id| id.to_string()),
            main,
            current,
            missing: if main {
                !path.is_dir()
            } else {
                !path.join(".git").exists()
            },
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

/// Ce qui, dans la liste des worktrees, doit la faire relire : un worktree ajouté, retiré, disparu, ou un autre que celui
/// de `path` qui change de branche ou de commit détaché. Les gestes faits dans `path` n'y comptent pas.
pub(crate) type Snapshot = Vec<(PathBuf, bool, Option<String>, Option<String>)>;

pub(crate) fn snapshot(path: &Path) -> Option<Snapshot> {
    let worktrees = read_worktrees(path).ok()?;
    Some(
        worktrees
            .into_iter()
            .map(|w| {
                let detached = if w.branch.is_none() { w.head } else { None };
                if w.current {
                    (w.path, w.missing, None, None)
                } else {
                    (w.path, w.missing, w.branch, detached)
                }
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
    let mut out = vec![(dirs.common.clone(), false)];
    if worktrees.is_dir() {
        out.push((worktrees.clone(), true));
    }
    if dirs.own != dirs.common && !dirs.own.starts_with(&worktrees) {
        out.push((dirs.own.clone(), true));
    }
    out
}
