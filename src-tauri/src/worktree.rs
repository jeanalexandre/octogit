//! Worktrees du dépôt ouvert, tels que `BranchSidebar` et le graphe les montrent, et dépôt dont un worktree dépend
//! (son profil, l'entrée de Recent). Aucune dépendance au runtime Tauri.

use std::path::{Path, PathBuf};

use octogit_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;

/// Un worktree du dépôt ouvert, principal ou lié.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WorktreeView {
    /// Nom du dossier.
    pub name: String,
    pub path: String,
    /// Branche courante du worktree ; `None` : HEAD détachée (ou illisible).
    pub branch: Option<String>,
    /// Commit que désigne sa HEAD ; `None` : branche sans commit, ou HEAD illisible.
    pub head: Option<String>,
    /// Worktree principal du dépôt.
    pub main: bool,
    /// Worktree affiché dans `History`.
    pub current: bool,
    /// Son dossier a disparu : il reste listé et ne s'ouvre pas.
    pub missing: bool,
}

/// Événement `worktrees-changed` (typé par tauri-specta) : les worktrees du dépôt surveillé ont changé au terminal, le
/// dépôt est à relire.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, tauri_specta::Event)]
#[serde(rename_all = "camelCase")]
pub struct WorktreesChanged {
    pub path: String,
}

/// Worktrees du dépôt de `path`, le principal d'abord. Une lecture impossible rend une liste vide : elle n'empêche pas
/// d'afficher le dépôt.
pub fn worktree_views(path: &Path) -> Vec<WorktreeView> {
    octogit_git::read_worktrees(path)
        .unwrap_or_default()
        .into_iter()
        .map(|w| WorktreeView {
            name: w.name,
            path: w.path.to_string_lossy().into_owned(),
            branch: w.branch,
            head: w.head,
            main: w.main,
            current: w.current,
            missing: w.missing,
        })
        .collect()
}

/// `path` sous le chemin que Recent connaît déjà pour ce dossier : Git écrit des chemins réels, l'utilisateur a pu
/// ouvrir le dépôt par un lien symbolique.
pub fn known_path(store: &Store, path: &Path) -> PathBuf {
    let recent = store.recent_repositories();
    if recent.iter().any(|r| r.path == path) {
        return path.to_path_buf();
    }
    let Ok(real) = path.canonicalize() else {
        return path.to_path_buf();
    };
    recent
        .into_iter()
        .map(|r| r.path)
        .find(|known| known.canonicalize().is_ok_and(|k| k == real))
        .unwrap_or_else(|| path.to_path_buf())
}

/// Dépôt dont `repo` est un worktree, sous le chemin que Recent connaît : c'est lui que les règles et le choix manuel
/// rattachent à un profil. `repo` lui-même si ce n'est pas un worktree lié.
pub fn owner(store: &Store, repo: &Path) -> PathBuf {
    let root = octogit_git::repository_root(repo);
    if root == repo {
        return root;
    }
    known_path(store, &root)
}
