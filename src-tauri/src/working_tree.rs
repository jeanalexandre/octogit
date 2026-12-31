//! Arbre de travail pour `WorkingChanges` : lecture, Stage all, Unstage all, surveillance.
//! Aucune dépendance au runtime Tauri : testable seule (le watcher de `octogit-git` fait le travail).

use std::path::Path;

use octogit_git::RefsWrite;
use octogit_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;

use crate::detail::{ChangeStatusView, FileChangeView};
use crate::launch::{repository_view, RepositoryView};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct WorkingTreeView {
    /// Modifiés, supprimés ou non suivis (non suivi : ajouté), triés par chemin.
    pub unstaged: Vec<FileChangeView>,
    /// Différences entre l'index et `HEAD`, triées par chemin.
    pub staged: Vec<FileChangeView>,
}

/// Événement `working-tree-changed` (typé par tauri-specta) : le dépôt surveillé et son nouvel état.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, tauri_specta::Event)]
#[serde(rename_all = "camelCase")]
pub struct WorkingTreeChanged {
    pub path: String,
    pub tree: WorkingTreeView,
}

fn view(files: Vec<octogit_git::FileChange>) -> Vec<FileChangeView> {
    files
        .into_iter()
        .map(|f| FileChangeView {
            path: f.path,
            old_path: f.old_path,
            status: match f.status {
                octogit_git::ChangeStatus::Renamed => ChangeStatusView::Renamed,
                octogit_git::ChangeStatus::Modified => ChangeStatusView::Modified,
                octogit_git::ChangeStatus::Added => ChangeStatusView::Added,
                octogit_git::ChangeStatus::Deleted => ChangeStatusView::Deleted,
                octogit_git::ChangeStatus::Untracked => ChangeStatusView::Untracked,
                octogit_git::ChangeStatus::Conflicted => ChangeStatusView::Conflicted,
            },
        })
        .collect()
}

impl From<octogit_git::WorkingTree> for WorkingTreeView {
    fn from(tree: octogit_git::WorkingTree) -> Self {
        WorkingTreeView {
            unstaged: view(tree.unstaged),
            staged: view(tree.staged),
        }
    }
}

/// État de l'arbre de travail du dépôt `path` ; l'erreur est un message lisible.
pub fn working_tree(path: &Path) -> Result<WorkingTreeView, String> {
    octogit_git::read_working_tree_shown(path)
        .map(Into::into)
        .map_err(|e| e.to_string())
}

/// Stage all : tout passe dans l'index ; rend le nouvel état.
pub fn stage_all(path: &Path) -> Result<WorkingTreeView, String> {
    octogit_git::stage_all(path)
        .map(Into::into)
        .map_err(|e| e.to_string())
}

/// Unstage all : l'index revient à `HEAD` ; rend le nouvel état.
pub fn unstage_all(path: &Path) -> Result<WorkingTreeView, String> {
    octogit_git::unstage_all(path)
        .map(Into::into)
        .map_err(|e| e.to_string())
}

/// Stage file ou Unstage file : le fichier entier ; rend le nouvel état.
pub fn move_file(path: &Path, file: &str, stage: bool) -> Result<WorkingTreeView, String> {
    if stage {
        octogit_git::stage_file(path, file)
    } else {
        octogit_git::unstage_file(path, file)
    }
    .map(Into::into)
    .map_err(|e| e.to_string())
}

/// Stage ou Unstage de lignes choisies (rang dans le diff ; un bloc : toutes ses lignes) ; rend le nouvel état.
pub fn move_lines(
    path: &Path,
    file: &str,
    lines: &[u32],
    stage: bool,
) -> Result<WorkingTreeView, String> {
    if stage {
        octogit_git::stage_lines(path, file, lines)
    } else {
        octogit_git::unstage_lines(path, file, lines)
    }
    .map(Into::into)
    .map_err(|e| e.to_string())
}

/// Discard this file d'un fichier de Unstaged (`staged` faux) ou de Staged (retour à `HEAD`) ; rend le nouvel état.
pub fn discard_file(path: &Path, file: &str, staged: bool) -> Result<WorkingTreeView, String> {
    octogit_git::discard_file(path, file, staged)
        .map(Into::into)
        .map_err(|e| e.to_string())
}

/// Discard all : tout l'arbre revient à `HEAD`, les fichiers non suivis sont supprimés, les ignorés gardés.
pub fn discard_all(path: &Path) -> Result<WorkingTreeView, String> {
    octogit_git::discard_all(path)
        .map(Into::into)
        .map_err(|e| e.to_string())
}

/// Résultat d'un commit ou d'un amend : l'arbre de travail, et le dépôt relu (le nouveau commit est
/// en tête du graphe). Le profil et l'écart du dépôt ne sont pas relus : l'appelant garde les siens.
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct CommittedView {
    pub tree: WorkingTreeView,
    pub repository: RepositoryView,
}

/// Commit (ou amend) des fichiers indexés ; l'erreur est la sortie de Git.
pub fn commit(
    path: &Path,
    summary: &str,
    description: &str,
    amend: bool,
) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    let tree = octogit_git::commit(path, summary, description, amend).map_err(|e| e.to_string())?;
    committed(path, tree)
}

fn committed(path: &Path, tree: octogit_git::WorkingTree) -> Result<CommittedView, String> {
    let repository =
        repository_view(path).ok_or_else(|| "Could not read the repository.".to_string())?;
    Ok(CommittedView {
        tree: tree.into(),
        repository,
    })
}

/// Garde « opération en cours » : refuse tant qu'un merge, un rebase, un cherry-pick ou un revert est en cours dans
/// `path` (lancé par Octogit ou au terminal). Refait par le cœur avant tout sous-processus Git des gestes qui la
/// gêneraient, sans se fier à l'interface. Une lecture impossible ne refuse pas : le geste échoue de lui-même.
pub fn ensure_no_operation(path: &Path) -> Result<(), String> {
    match octogit_git::read_operation(path) {
        Ok(Some(_)) => Err("Operation in progress.".to_string()),
        _ => Ok(()),
    }
}

/// Garde « HEAD détachée » : refuse avec « No current branch. » sans branche courante. Refait par le cœur avant tout
/// sous-processus Git de Cherry-pick, Revert, Reset et du rebase interactif, après « Operation in progress. » et avant
/// l'identité. Une lecture impossible ne refuse pas : le geste échoue de lui-même.
pub fn ensure_on_branch(path: &Path) -> Result<(), String> {
    match octogit_git::current_branch(path) {
        Ok(None) => Err("No current branch.".to_string()),
        _ => Ok(()),
    }
}

/// Garde « modifications non commitées » : refuse avec `reason` (texte exact de la spec) tant que des fichiers
/// suivis ont des modifications, indexées ou non (les fichiers non suivis ne comptent pas). Refait par le cœur
/// avant tout sous-processus Git qui écrit. Une lecture impossible ne refuse pas : le geste échoue de lui-même.
pub fn ensure_clean(path: &Path, reason: &str) -> Result<(), String> {
    match octogit_git::has_uncommitted_changes(path) {
        Ok(true) => Err(reason.to_string()),
        _ => Ok(()),
    }
}

pub const DIRTY_MERGING: &str = "Commit or stash your changes before merging.";
pub const DIRTY_REBASING: &str = "Commit or stash your changes before rebasing.";
pub const DIRTY_CHERRY_PICKING: &str = "Commit or stash your changes before cherry-picking.";
pub const DIRTY_REVERTING: &str = "Commit or stash your changes before reverting.";
pub const DIRTY_PULLING: &str = "Commit or stash your changes before pulling.";
pub const DIRTY_SWITCHING: &str = "Commit or stash your changes before switching branches.";

/// Stash (message optionnel, fichiers non suivis compris) ; rend l'arbre propre et le dépôt relu (le stash
/// est une ref). Aucun commit de l'historique n'est écrit : pas de contrôle d'identité.
pub fn stash_changes(path: &Path, message: Option<&str>) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    let tree = octogit_git::stash_push(path, message).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Pop du stash `stash` (`stash@{n}`), sinon du dernier. Un conflit n'est pas une erreur : le stash reste,
/// et les fichiers en conflit sont dans l'arbre rendu.
pub fn pop_stash(path: &Path, stash: Option<&str>) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    let tree = octogit_git::stash_pop(path, stash).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Apply du stash `stash` (`stash@{n}`) : il reste dans la liste.
pub fn apply_stash(path: &Path, stash: &str) -> Result<CommittedView, String> {
    let tree = octogit_git::stash_apply(path, stash).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Done d'un Pop ou d'un Apply en conflit : fichiers désindexés, stash gardé. Aucun commit : pas de contrôle d'identité.
pub fn finish_stash_conflict(path: &Path) -> Result<CommittedView, String> {
    let tree = octogit_git::stash_conflict_done(path).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Abort d'un Pop ou d'un Apply en conflit : fichiers touchés remis comme avant, stash gardé.
pub fn abort_stash_conflict(path: &Path, stash: &str) -> Result<CommittedView, String> {
    let tree = octogit_git::stash_conflict_abort(path, stash).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Mode d'un reset qui garde l'arbre de travail (Hard : autre geste, avec confirmation).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, serde::Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum ResetModeView {
    /// Les changements des commits retirés restent indexés.
    Soft,
    /// Les changements des commits retirés restent non indexés.
    Mixed,
}

/// Reset de la branche courante sur `target` (SHA, branche ou `origin/…`) ; rend l'arbre et le dépôt relus.
/// Aucun commit n'est créé : pas de contrôle d'identité.
pub fn reset_branch(
    path: &Path,
    target: &str,
    mode: ResetModeView,
) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    ensure_on_branch(path)?;
    let mode = match mode {
        ResetModeView::Soft => octogit_git::ResetMode::Soft,
        ResetModeView::Mixed => octogit_git::ResetMode::Mixed,
    };
    let tree = octogit_git::reset_branch(path, target, mode).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Commit retiré par un Hard reset : identifiant complet et résumé.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct LostCommitView {
    pub id: String,
    pub summary: String,
}

/// Ce qu'un Hard reset fait perdre : commits retirés de la branche courante (du plus récent au plus ancien) et
/// fichiers suivis modifiés (les non suivis ne sont pas listés : ils ne bougent pas).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ResetLossView {
    pub commits: Vec<LostCommitView>,
    pub files: Vec<FileChangeView>,
}

/// Aperçu sans effet d'un Hard reset de la branche courante sur `target`.
pub fn reset_hard_preview(path: &Path, target: &str) -> Result<ResetLossView, String> {
    let loss = octogit_git::reset_hard_loss(path, target).map_err(|e| e.to_string())?;
    Ok(ResetLossView {
        commits: loss
            .commits
            .into_iter()
            .map(|c| LostCommitView {
                id: c.id,
                summary: c.summary,
            })
            .collect(),
        files: view(loss.files),
    })
}

/// Hard reset de la branche courante sur `target` ; rend l'arbre et le dépôt relus. Aucun commit n'est créé :
/// pas de contrôle d'identité.
pub fn reset_hard(path: &Path, target: &str) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    ensure_on_branch(path)?;
    let tree = octogit_git::reset_hard(path, target).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Drop du stash `stash` (`stash@{n}`).
pub fn drop_stash(path: &Path, stash: &str) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    let tree = octogit_git::stash_drop(path, stash).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Amend du seul message du dernier commit (index et arbre de travail intacts) ; la même garde d'identité
/// que `commit_checked`, refaite ici, rien n'est créé en cas de refus. L'erreur est la sortie de Git.
pub fn amend_message_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    summary: &str,
    description: &str,
) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    crate::attach::ensure_conform(store, path, home)?;
    let tree = octogit_git::amend_message(path, summary, description).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Cherry-pick de `commit` (SHA, branche ou `origin/…`) sur la branche courante, sans dialogue : même garde
/// d'identité que `commit_checked`, refaite ici, rien n'est créé en cas de refus. Un conflit n'est pas un refus : le
/// cherry-pick reste en cours (`conflict`). Un cherry-pick sans changement est annulé (dépôt inchangé) ; l'erreur est
/// la sortie de Git, sa première ligne en est la raison.
pub fn cherry_pick_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    commit: &str,
) -> Result<OperationOutcomeView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    ensure_on_branch(path)?;
    octogit_git::refuse_merge_commit(path, commit).map_err(|e| e.to_string())?;
    crate::attach::ensure_conform(store, path, home)?;
    ensure_clean(path, DIRTY_CHERRY_PICKING)?;
    let outcome = octogit_git::cherry_pick(path, commit).map_err(|e| e.to_string())?;
    outcome_view(path, outcome)
}

/// Revert de `commit` sur la branche courante, sans dialogue : mêmes garde et refus que `cherry_pick_checked`.
pub fn revert_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    commit: &str,
) -> Result<OperationOutcomeView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    ensure_on_branch(path)?;
    octogit_git::refuse_merge_commit(path, commit).map_err(|e| e.to_string())?;
    crate::attach::ensure_conform(store, path, home)?;
    ensure_clean(path, DIRTY_REVERTING)?;
    let outcome = octogit_git::revert(path, commit).map_err(|e| e.to_string())?;
    outcome_view(path, outcome)
}

/// Issue d'une opération lancée ou continuée (merge, rebase, cherry-pick, revert) : l'arbre et le dépôt relus, et
/// `conflict` vrai si elle s'est arrêtée sur un conflit (elle reste en cours : `ConflictResolver` s'ouvre, ce n'est
/// pas un refus).
#[derive(Debug, Clone, PartialEq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OperationOutcomeView {
    pub tree: WorkingTreeView,
    pub repository: RepositoryView,
    pub conflict: bool,
}

pub(crate) fn outcome_view(
    path: &Path,
    outcome: octogit_git::OperationOutcome,
) -> Result<OperationOutcomeView, String> {
    let view = committed(path, outcome.tree)?;
    Ok(OperationOutcomeView {
        tree: view.tree,
        repository: view.repository,
        conflict: outcome.conflict,
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum OperationKindView {
    Merge,
    Rebase,
    CherryPick,
    Revert,
}

/// Étape d'un rebase (« 2 / 5 »).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OperationStepView {
    pub current: u32,
    pub total: u32,
}

/// Opération laissée en cours dans le dépôt, lue de `.git` (lancée par Octogit ou au terminal).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OperationStateView {
    pub kind: OperationKindView,
    /// Branche qui reçoit (courante, ou branche rejouée d'un rebase).
    pub receiving: String,
    /// Merge : branche fusionnée ; rebase : base ; cherry-pick et revert : SHA abrégé du commit.
    pub other: String,
    pub step: Option<OperationStepView>,
}

/// L'opération en cours de `path`, ou `None`.
pub fn read_operation(path: &Path) -> Result<Option<OperationStateView>, String> {
    let state = octogit_git::read_operation(path).map_err(|e| e.to_string())?;
    Ok(state.map(|s| OperationStateView {
        kind: match s.kind {
            octogit_git::OperationKind::Merge => OperationKindView::Merge,
            octogit_git::OperationKind::Rebase => OperationKindView::Rebase,
            octogit_git::OperationKind::CherryPick => OperationKindView::CherryPick,
            octogit_git::OperationKind::Revert => OperationKindView::Revert,
        },
        receiving: s.receiving,
        other: s.other,
        step: s
            .step
            .map(|(current, total)| OperationStepView { current, total }),
    }))
}

/// Merge de `source` dans `receiving` (la branche courante), toujours avec un commit de merge, sans dialogue : même
/// garde d'identité que `cherry_pick_checked`, rien n'est créé en cas de refus. « Already up to date. » est un refus ;
/// un conflit ne l'est pas : le merge reste en cours (`conflict`). L'erreur est la sortie de Git, sa première ligne
/// en est la raison.
pub fn merge_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    source: &str,
    receiving: &str,
) -> Result<OperationOutcomeView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    crate::attach::ensure_conform(store, path, home)?;
    ensure_clean(path, DIRTY_MERGING)?;
    let outcome = octogit_git::merge(path, source, receiving).map_err(|e| e.to_string())?;
    outcome_view(path, outcome)
}

/// Continue de l'opération en cours (merge, rebase, cherry-pick, revert) : commit au message que Git propose. Même
/// garde d'identité que `merge_checked`, refaite ici pour toutes les opérations : un dépôt non conforme ou sans
/// profil refuse, l'opération reste en cours. Un refus de Git (fichier encore en conflit) la laisse aussi ; l'erreur
/// est sa sortie, première ligne en tête. Un rebase qui s'arrête de nouveau rend `conflict` vrai.
pub fn continue_operation_checked(
    store: &Store,
    home: &Path,
    path: &Path,
) -> Result<OperationOutcomeView, String> {
    let _write = RefsWrite::start(path);
    crate::attach::ensure_conform(store, path, home)?;
    let outcome = octogit_git::continue_operation(path).map_err(|e| e.to_string())?;
    outcome_view(path, outcome)
}

/// Abort de l'opération en cours : la branche, l'index et l'arbre de travail reviennent comme avant. Aucun commit
/// n'est créé : pas de contrôle d'identité. Rend l'arbre et le dépôt relus.
pub fn abort_operation(path: &Path) -> Result<CommittedView, String> {
    let _write = RefsWrite::start(path);
    let tree = octogit_git::abort_operation(path).map_err(|e| e.to_string())?;
    committed(path, tree)
}

/// Rebase de `receiving` (la branche courante) sur `onto`, sans dialogue : mêmes garde et refus que `merge_checked` ;
/// un conflit laisse le rebase en cours (`conflict`).
pub fn rebase_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    onto: &str,
    receiving: &str,
) -> Result<OperationOutcomeView, String> {
    let _write = RefsWrite::start(path);
    ensure_no_operation(path)?;
    crate::attach::ensure_conform(store, path, home)?;
    ensure_clean(path, DIRTY_REBASING)?;
    let outcome = octogit_git::rebase(path, onto, receiving).map_err(|e| e.to_string())?;
    outcome_view(path, outcome)
}

/// Commit ou amend refusé tant que l'identité locale diffère du profil rattaché : le contrôle est refait
/// ici, au moment du commit, sans se fier à ce que l'interface affiche. Rien n'est créé en cas de refus.
pub fn commit_checked(
    store: &Store,
    home: &Path,
    path: &Path,
    summary: &str,
    description: &str,
    amend: bool,
) -> Result<CommittedView, String> {
    crate::attach::ensure_conform(store, path, home)?;
    commit(path, summary, description, amend)
}

/// Événement `repo-config-changed` (typé par tauri-specta) : le `.git/config` du dépôt surveillé a changé
/// (l'identité est à relire).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, tauri_specta::Event)]
#[serde(rename_all = "camelCase")]
pub struct RepoConfigChanged {
    pub path: String,
}

/// Événement `repository-changed` (typé par tauri-specta) : une branche, un tag, une `origin/…` ou un worktree du dépôt
/// surveillé a changé hors d'Octogit, le dépôt est à relire.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, tauri_specta::Event)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryChanged {
    pub path: String,
}

/// Surveille `path` : `on_change` reçoit l'événement à chaque changement hors d'Octogit, `on_config`
/// quand le `.git/config` a changé, `on_repository` quand une ref ou un worktree a changé hors d'Octogit.
pub fn watch(
    path: &Path,
    on_change: impl Fn(WorkingTreeChanged) + Send + 'static,
    on_config: impl Fn(RepoConfigChanged) + Send + 'static,
    on_repository: impl Fn(RepositoryChanged) + Send + 'static,
) -> Result<octogit_git::WorkingTreeWatcher, String> {
    let key = path.to_string_lossy().into_owned();
    let config_key = key.clone();
    let repository_key = key.clone();
    octogit_git::WorkingTreeWatcher::start_with_events(
        path,
        move |tree| {
            on_change(WorkingTreeChanged {
                path: key.clone(),
                tree: tree.into(),
            });
        },
        move || {
            on_config(RepoConfigChanged {
                path: config_key.clone(),
            });
        },
        move || {
            on_repository(RepositoryChanged {
                path: repository_key.clone(),
            });
        },
    )
    .map_err(|e| e.to_string())
}

/// Remplace la surveillance de `slot` : l'ancienne s'arrête d'abord. Un `path` vide n'en lance
/// pas d'autre (aucun dépôt ouvert).
pub fn replace_watch(
    slot: &mut Option<octogit_git::WorkingTreeWatcher>,
    path: &str,
    on_change: impl Fn(WorkingTreeChanged) + Send + 'static,
    on_config: impl Fn(RepoConfigChanged) + Send + 'static,
    on_repository: impl Fn(RepositoryChanged) + Send + 'static,
) -> Result<(), String> {
    *slot = None;
    if !path.is_empty() {
        *slot = Some(watch(Path::new(path), on_change, on_config, on_repository)?);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;
    use std::sync::mpsc;
    use std::time::Duration;

    fn repo(name: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("octogit-app-wt-{}-{name}", std::process::id()));
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/wip.sh");
        assert!(Command::new("sh")
            .arg(script)
            .arg(dir.join("repo"))
            .status()
            .unwrap()
            .success());
        dir.join("repo")
    }

    fn paths(files: &[FileChangeView]) -> Vec<(&str, ChangeStatusView)> {
        files.iter().map(|f| (f.path.as_str(), f.status)).collect()
    }

    #[test]
    fn preparer_un_commit_ca_1_the_view_splits_unstaged_and_staged_with_their_status() {
        let repo = repo("view");
        let tree = working_tree(&repo).unwrap();
        assert_eq!(
            paths(&tree.unstaged),
            [
                ("file.txt", ChangeStatusView::Modified),
                ("notes.txt", ChangeStatusView::Untracked)
            ]
        );
        assert_eq!(
            paths(&tree.staged),
            [("keep.txt", ChangeStatusView::Modified)]
        );
        assert!(working_tree(Path::new("/nonexistent")).is_err());
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }

    #[test]
    fn preparer_un_commit_ca_5_stage_all_then_unstage_all_move_every_file_between_the_lists() {
        let repo = repo("stage");
        let staged = stage_all(&repo).unwrap();
        assert!(staged.unstaged.is_empty());
        assert_eq!(staged.staged.len(), 3);
        let unstaged = unstage_all(&repo).unwrap();
        assert!(unstaged.staged.is_empty());
        assert_eq!(unstaged.unstaged.len(), 3);
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }

    #[test]
    fn preparer_un_commit_ca_12_commit_returns_the_new_tree_and_the_graph_with_the_commit_on_top() {
        let repo = repo("commit");
        let done = commit(&repo, "feat: from the view", "Body.", false).unwrap();
        assert!(done.tree.staged.is_empty());
        assert_eq!(done.tree.unstaged.len(), 2);
        assert_eq!(done.repository.commits[0].summary, "feat: from the view");
        assert!(commit(&repo, "", "", false).is_err());
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }

    #[test]
    fn preparer_un_commit_ca_17_stash_then_pop_return_the_tree_and_the_graph_with_the_stash_ref() {
        use crate::launch::RefKindView;
        let repo = repo("stash");
        let stashed = stash_changes(&repo, Some("park it")).unwrap();
        assert!(stashed.tree.unstaged.is_empty() && stashed.tree.staged.is_empty());
        let stashes: Vec<_> = stashed
            .repository
            .refs
            .iter()
            .filter(|r| r.kind == RefKindView::Stash)
            .collect();
        assert_eq!(stashes.len(), 1);
        assert_eq!(stashes[0].name, "stash@{0}");
        let applied = apply_stash(&repo, "stash@{0}").unwrap();
        assert_eq!(applied.tree.unstaged.len(), 3);
        assert_eq!(
            applied
                .repository
                .refs
                .iter()
                .filter(|r| r.kind == RefKindView::Stash)
                .count(),
            1
        );
        let dropped = drop_stash(&repo, "stash@{0}").unwrap();
        assert!(dropped
            .repository
            .refs
            .iter()
            .all(|r| r.kind != RefKindView::Stash));
        assert!(pop_stash(&repo, None).is_err());
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }

    #[test]
    fn preparer_un_commit_ca_4_an_empty_path_stops_the_watching() {
        let repo = repo("stop");
        let (tx, rx) = mpsc::channel();
        let mut slot = None;
        replace_watch(
            &mut slot,
            &repo.to_string_lossy(),
            move |event| {
                let _ = tx.send(event);
            },
            |_| {},
            |_| {},
        )
        .unwrap();
        assert!(slot.is_some());
        replace_watch(&mut slot, "", |_| {}, |_| {}, |_| {}).unwrap();
        assert!(slot.is_none());
        std::fs::write(repo.join("after-stop.txt"), "x\n").unwrap();
        assert!(rx.recv_timeout(Duration::from_millis(1500)).is_err());
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }

    #[test]
    fn preparer_un_commit_ca_4_the_event_carries_the_path_and_the_new_state() {
        let repo = repo("event");
        let (tx, rx) = mpsc::channel();
        let _watcher = watch(
            &repo,
            move |event| {
                let _ = tx.send(event);
            },
            |_| {},
            |_| {},
        )
        .unwrap();
        std::fs::write(repo.join("outside.txt"), "x\n").unwrap();
        let event = rx.recv_timeout(Duration::from_secs(5)).expect("an event");
        assert_eq!(event.path, repo.to_string_lossy());
        assert!(event.tree.unstaged.iter().any(|f| f.path == "outside.txt"));
        let _ = std::fs::remove_dir_all(repo.parent().unwrap());
    }
}
