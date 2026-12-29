//! Worktrees du dépôt ouvert, tels que `BranchSidebar` et le graphe les montrent, et dépôt dont un worktree dépend
//! (son profil, l'entrée de Recent). Suppression d'un worktree. Aucune dépendance au runtime Tauri.

use std::path::{Path, PathBuf};

use octogit_git::DeleteWorktreeError;
use octogit_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::launch::{repository_view, RepositoryView};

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
    /// Verrouillé (`git worktree lock`) : il ne se supprime pas.
    pub locked: bool,
    /// Merge, rebase, cherry-pick ou revert en cours dans son dossier : il ne se supprime pas.
    pub operation: bool,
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
            locked: w.locked,
            operation: w.operation,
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

/// Ce que dit la confirmation de « Delete worktree ».
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DeleteWorktreePlanView {
    pub name: String,
    pub path: String,
    /// Branche proposée à la suppression ; `None` : HEAD détachée, pas de case.
    pub branch: Option<String>,
    /// Commits de `branch` portés par aucune autre branche.
    pub unmerged: u32,
    /// Fichiers modifiés, indexés ou non suivis ; un dépôt Git imbriqué non suivi compte pour un.
    pub uncommitted: u32,
    /// Son dossier a disparu : seule son entrée sera retirée.
    pub missing: bool,
    /// État initial de la case : le dernier choix mémorisé par le profil du dépôt, cochée sans profil.
    pub delete_branch: bool,
}

/// Le worktree est supprimé. `branch_error` : sa branche devait l'être aussi et ne l'a pas été (message d'une ligne, puis
/// la sortie de Git).
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DeletedWorktreeView {
    pub repository: RepositoryView,
    pub branch_error: Option<String>,
}

fn delete_message(error: DeleteWorktreeError) -> String {
    match error {
        DeleteWorktreeError::Failed { output } => {
            octogit_git::failure_text("The worktree could not be deleted.", &output)
        }
        other => other.to_string(),
    }
}

/// Le worktree n'existe plus, une partie de son dossier si : le chemin à supprimer à la main, et `branch`, la branche
/// qui devait partir aussi et reste. Puis la sortie de Git (« Details »).
fn folder_left_message(target: &Path, branch: Option<&str>, output: &str) -> String {
    let kept = branch.map_or_else(String::new, |b| format!(" Branch {b} was kept."));
    format!(
        "Worktree {} was removed, but its folder could not be fully deleted. Delete it by hand: {}.{kept}\n{}",
        crate::launch::folder_name(target),
        target.display(),
        output.trim()
    )
}

/// Lit ce que « Delete worktree » de `target` fera perdre, et l'état mémorisé de la case. N'écrit rien.
pub fn plan_delete_worktree(
    store: &Store,
    home: &Path,
    path: &Path,
    target: &str,
) -> Result<DeleteWorktreePlanView, String> {
    let deletion =
        octogit_git::plan_delete_worktree(path, Path::new(target)).map_err(delete_message)?;
    let profile = crate::attach::resolve(store, &store.profiles(), path, home);
    Ok(DeleteWorktreePlanView {
        name: deletion.worktree.name,
        path: target.to_string(),
        branch: deletion.branch,
        unmerged: deletion.unmerged,
        uncommitted: deletion.uncommitted,
        missing: deletion.worktree.missing,
        delete_branch: profile.is_none_or(|(profile, _)| profile.delete_worktree_branch),
    })
}

/// Mémorise l'état de la case dans le profil de `path` ; rien sans profil. Un échec d'écriture est ignoré : la
/// suppression confirmée a lieu quand même.
fn remember_choice(store: &Store, home: &Path, path: &Path, delete_branch: bool) {
    let mut profiles = store.profiles();
    let Some((attached, _)) = crate::attach::resolve(store, &profiles, path, home) else {
        return;
    };
    if attached.delete_worktree_branch == delete_branch {
        return;
    }
    if let Some(profile) = profiles.iter_mut().find(|p| p.id == attached.id) {
        profile.delete_worktree_branch = delete_branch;
        let _ = store.set_profiles(&profiles);
    }
}

/// « Delete worktree » confirmé dans le dépôt `path` : supprime le worktree `target`, puis `branch`, celle que la
/// confirmation a proposée, si `delete_branch` ; relit le dépôt. Le worktree gardé, la branche l'est aussi. L'identité
/// n'entre pas en jeu : aucun commit, rien sur `origin`.
pub fn delete_worktree(
    store: &Store,
    home: &Path,
    path: &Path,
    target: &str,
    branch: Option<&str>,
    delete_branch: bool,
) -> Result<DeletedWorktreeView, String> {
    if branch.is_some() {
        remember_choice(store, home, path, delete_branch);
    }
    crate::working_tree::ensure_no_operation(path)?;
    let target = Path::new(target);
    let branch = branch.filter(|_| delete_branch);
    octogit_git::delete_worktree(path, target).map_err(|error| match error {
        DeleteWorktreeError::FolderLeft { output } => folder_left_message(target, branch, &output),
        other => delete_message(other),
    })?;
    let branch_error = branch.and_then(|branch| {
        let error = octogit_git::delete_branch(path, branch, octogit_git::FETCH_TIMEOUT).err()?;
        Some(format!(
            "Worktree {} was deleted, but branch {branch} could not be deleted: {}",
            crate::launch::folder_name(target),
            crate::fetch::branch_message(error)
        ))
    });
    let repository =
        repository_view(path).ok_or_else(|| "Could not read the repository.".to_string())?;
    Ok(DeletedWorktreeView {
        repository,
        branch_error,
    })
}
