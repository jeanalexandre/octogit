//! Commandes Tauri exposées à l'interface. Aucune logique : elles délèguent.

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use octogit_store::Store;
use tauri::Manager;

use crate::attach::{self, ProfileBadgeView};
use crate::clone::{self, CloneError};
use crate::conflict::{self, ConflictContentView, ConflictListView};
use crate::data_dir;
use crate::detail::{self, CommitDetailView};
use crate::fetch;
use crate::launch::{self, GitInstallRefusal, LaunchState, RepositoryView};
use crate::open::{self, OpenError, RecentView};
use crate::palettes::{self, CustomPaletteView};
use crate::preferences::{
    self, Column, ColumnWidth, DiffLayout, Palettes, SectionLayoutView, SyncAction, Theme,
};
use crate::profiles::{self, ProfileView};
use crate::propagate::{self, SavedProfileView};
use crate::rebase_plan::{self, RebasePlanView};
use crate::ssh_keys::{self, ConnectionTestView, SshKeyView};
use crate::working_tree::{
    self, CommittedView, OperationOutcomeView, OperationStateView, WorkingTreeView,
};
use crate::worktree::{DeleteWorktreePlanView, DeletedWorktreeView};

/// Une ouverture de dépôt à la fois (voir `open_repository`).
static OPENING: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Exécute une lecture sur le pool de `spawn_blocking` : une commande Tauri synchrone tourne sur le fil
/// principal, et la fenêtre ne répond plus tant que `git` n'a pas fini. Une tâche interrompue (panique)
/// relance la panique, comme l'aurait fait l'appel direct.
async fn off_main_thread<T: Send + 'static>(work: impl FnOnce() -> T + Send + 'static) -> T {
    match tauri::async_runtime::spawn_blocking(work).await {
        Ok(value) => value,
        Err(error) => std::panic::resume_unwind(Box::new(error.to_string())),
    }
}

/// Contrôle des données au lancement, avant toute autre commande : `None` si les fichiers se lisent, sinon
/// l'erreur de `DataVersionError` (données écrites par une version plus récente). N'écrit rien.
#[tauri::command]
#[specta::specta]
pub fn check_data_version(
    app: tauri::AppHandle,
) -> Option<crate::data_check::DataVersionErrorView> {
    crate::data_check::check(
        &Store::new(data_dir()),
        &app.package_info().version.to_string(),
    )
}

/// Quitte l'application (Quit de `DataVersionError`).
#[tauri::command]
#[specta::specta]
pub fn quit_app(app: tauri::AppHandle) {
    app.exit(0);
}

#[tauri::command]
#[specta::specta]
pub fn get_launch_state() -> LaunchState {
    launch::launch_state(&Store::new(data_dir()))
}

/// Ouvre l'installation des Command Line Tools d'Apple (`xcode-select --install`). Erreur : sortie brute du
/// système (affichée par S-55).
#[tauri::command]
#[specta::specta]
pub fn install_command_line_tools() -> Result<(), String> {
    octogit_platform::open_command_line_tools_install().map_err(|refused| refused.output)
}

/// Commande à copier quand l'installation d'Apple est refusée (texte fixe, jamais un texte venu de l'interface).
pub const INSTALL_COMMAND: &str = "xcode-select --install";

/// Copie `xcode-select --install` dans le presse-papiers (« Copy » de l'état « installation impossible »).
#[tauri::command]
#[specta::specta]
pub fn copy_install_command(app: tauri::AppHandle) -> Result<(), String> {
    octogit_platform::write_clipboard(&app, INSTALL_COMMAND)
}

/// Ouvre dans le navigateur par défaut la page de Git du système (Windows : téléchargement ; Linux :
/// instructions). Erreur : message brut du système et adresse de la page (affichés avec Copy).
#[tauri::command]
#[specta::specta]
pub fn open_git_install_page(app: tauri::AppHandle) -> Result<(), GitInstallRefusal> {
    octogit_platform::open_git_install_page(&app).map_err(GitInstallRefusal::from)
}

/// Vérifie les releases publiées (lecture seule) : la plus récente stable strictement supérieure à la version
/// installée, ou `None` si aucune. Erreur (hors ligne, GitHub injoignable, réponse illisible, 10 s sans réponse) :
/// cause en une ligne, que l'interface tait au lancement.
#[tauri::command]
#[specta::specta]
pub async fn check_update(
    app: tauri::AppHandle,
) -> Result<Option<crate::update::UpdateView>, String> {
    let installed = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || crate::update::check_update(&installed))
        .await
        .map_err(|e| e.to_string())?
}

/// Ouvre la page d'une release d'Octogit (`https://github.com/jeanalexandre/octogit/releases/…` seulement) dans le
/// navigateur par défaut. Erreur : message d'une ligne.
#[tauri::command]
#[specta::specta]
pub fn open_release_page(app: tauri::AppHandle, url: String) -> Result<(), String> {
    octogit_platform::open_release_page(&app, &url)
}

/// Ouvre un lien du changelog (`https://` seulement) dans le navigateur par défaut, jamais dans la webview.
/// Erreur : message d'une ligne.
#[tauri::command]
#[specta::specta]
pub fn open_changelog_link(app: tauri::AppHandle, url: String) -> Result<(), String> {
    octogit_platform::open_changelog_link(&app, &url)
}

/// Copie l'adresse de la page de Git du système (la même que celle ouverte par le bouton) dans le presse-papiers.
#[tauri::command]
#[specta::specta]
pub fn copy_git_install_address(app: tauri::AppHandle) -> Result<(), String> {
    let address = octogit_platform::git_install_address(octogit_platform::Os::current())
        .ok_or_else(|| "This system has no Git page to copy.".to_string())?;
    octogit_platform::write_clipboard(&app, address)
}

/// Système de ce poste et sa version (« macOS 15.2 »), affichés dans `ReportBugDialog`.
#[tauri::command]
#[specta::specta]
pub async fn get_system_description() -> String {
    off_main_thread(octogit_platform::system_description).await
}

/// Ouvre dans le navigateur par défaut la page de nouvelle issue d'Octogit pré-remplie (adresse vérifiée par
/// `octogit_platform::check_bug_report_address`). Erreur : le message brut du système, ou le refus de l'adresse.
#[tauri::command]
#[specta::specta]
pub fn open_bug_report(app: tauri::AppHandle, url: String) -> Result<(), String> {
    octogit_platform::open_bug_report(&app, &url)
}

/// Copie l'adresse d'un signalement de bug (Copy après un échec d'ouverture), vérifiée comme à l'ouverture.
#[tauri::command]
#[specta::specta]
pub fn copy_bug_report_address(app: tauri::AppHandle, url: String) -> Result<(), String> {
    octogit_platform::check_bug_report_address(&url)?;
    octogit_platform::write_clipboard(&app, &url)
}

/// Ouvre le menu d'édition natif (Cut, Copy, Paste, Select All) sous le pointeur, dans un champ de saisie.
#[tauri::command]
#[specta::specta]
pub fn open_edit_menu(window: tauri::Window) -> Result<(), String> {
    octogit_platform::popup_edit_menu(&window)
}

/// Revérifie Git (« Check again » et revérification automatique) : l'état de lancement normal quand Git
/// répond, `GitMissing` sinon.
#[tauri::command]
#[specta::specta]
pub fn recheck_git() -> LaunchState {
    launch::launch_state(&Store::new(data_dir()))
}

#[tauri::command]
#[specta::specta]
pub fn list_recent_repositories() -> Vec<RecentView> {
    open::recent_repositories(&Store::new(data_dir()))
}

#[tauri::command]
#[specta::specta]
pub async fn open_repository(path: String) -> Result<RepositoryView, OpenError> {
    off_main_thread(move || {
        // L'ouverture écrit (dépôts récents, identité à la première ouverture) : hors du fil principal, deux
        // ouvertures peuvent arriver ensemble, elles passent l'une après l'autre.
        let _guard = OPENING.lock().unwrap_or_else(|e| e.into_inner());
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        open::open_repository(&Store::new(data_dir()), Path::new(&path), now)
    })
    .await
}

/// « Open worktree » : ouvre un worktree du dépôt (lié ou principal) avec le profil du dépôt, sans l'ajouter à Recent.
#[tauri::command]
#[specta::specta]
pub async fn open_worktree(path: String) -> Result<RepositoryView, OpenError> {
    off_main_thread(move || {
        // Écrit comme `open_repository` (Recent, identité à la première ouverture) : même verrou.
        let _guard = OPENING.lock().unwrap_or_else(|e| e.into_inner());
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |d| d.as_secs());
        open::open_worktree_in(
            &Store::new(data_dir()),
            Path::new(&path),
            now,
            &crate::home_dir(),
        )
    })
    .await
}

/// Relit le dépôt affiché sans rien écrire (retour dans la fenêtre sur un worktree lié) : `profile` et `mismatch` sont
/// vides, l'appelant garde les siens.
#[tauri::command]
#[specta::specta]
pub async fn read_repository(path: String) -> Result<RepositoryView, OpenError> {
    off_main_thread(move || open::read_repository(&Store::new(data_dir()), Path::new(&path))).await
}

/// Lit ce que « Delete worktree » du worktree `worktree` (son chemin) fera perdre. Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn plan_delete_worktree(
    path: String,
    worktree: String,
) -> Result<DeleteWorktreePlanView, String> {
    off_main_thread(move || {
        crate::worktree::plan_delete_worktree(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &worktree,
        )
    })
    .await
}

/// Supprime le worktree `worktree`, puis `branch` (celle que la confirmation a proposée) si `delete_branch`, choix
/// mémorisé par le profil du dépôt ; relit le dépôt.
#[tauri::command]
#[specta::specta]
pub async fn delete_worktree(
    path: String,
    worktree: String,
    branch: Option<String>,
    delete_branch: bool,
) -> Result<DeletedWorktreeView, String> {
    off_main_thread(move || {
        crate::worktree::delete_worktree(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &worktree,
            branch.as_deref(),
            delete_branch,
        )
    })
    .await
}

/// Locate… : le dépôt mémorisé à `old_path` se trouve à `new_path` ; l'entrée de Recent, le rattachement
/// manuel et les états par dépôt suivent, puis le dépôt s'ouvre.
#[tauri::command]
#[specta::specta]
pub fn locate_repository(old_path: String, new_path: String) -> Result<RepositoryView, OpenError> {
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    open::locate_repository(
        &Store::new(data_dir()),
        Path::new(&old_path),
        Path::new(&new_path),
        now,
        &crate::home_dir(),
    )
}

/// Remove from recent : retire l'entrée de Recent, aucun fichier du disque n'est supprimé.
#[tauri::command]
#[specta::specta]
pub fn remove_recent_repository(path: String) -> Result<(), String> {
    open::remove_from_recent(&Store::new(data_dir()), Path::new(&path)).map_err(|e| e.to_string())
}

/// `IdentityMismatch`, « Overwrite with profile X » : écrit les valeurs du profil rattaché à `path`.
#[tauri::command]
#[specta::specta]
pub fn overwrite_identity(path: String) -> Result<(), String> {
    attach::overwrite_identity(
        &Store::new(data_dir()),
        Path::new(&path),
        &crate::home_dir(),
    )
}

/// `IdentityMismatch`, « Import local config into Octogit… » : nouveau profil pré-rempli avec le
/// `.git/config` local de `path` (rien n'est écrit, rien n'est enregistré).
#[tauri::command]
#[specta::specta]
pub fn import_local_config(path: String) -> Result<ProfileView, String> {
    attach::import_local_config(
        &Store::new(data_dir()),
        Path::new(&path),
        &crate::home_dir(),
    )
}

/// Rattache `path` au profil `profile_id` à la main (mémorisé, prioritaire sur les règles).
#[tauri::command]
#[specta::specta]
pub fn attach_repository(path: String, profile_id: String) -> Result<ProfileBadgeView, String> {
    attach::attach_manually(
        &Store::new(data_dir()),
        Path::new(&path),
        &profile_id,
        &crate::home_dir(),
    )
}

/// Menu de `ProfileBadge` : rattache `path` au profil choisi (mémorisé, prioritaire sur les règles).
#[tauri::command]
#[specta::specta]
pub fn choose_profile(path: String, profile_id: String) -> Result<attach::AttachmentView, String> {
    attach::choose_profile(
        &Store::new(data_dir()),
        Path::new(&path),
        &profile_id,
        &crate::home_dir(),
    )
}

/// Menu de `ProfileBadge`, « Reset to rules » : efface le choix manuel de `path`, le rattache par les règles.
#[tauri::command]
#[specta::specta]
pub fn reset_to_rules(path: String) -> Result<attach::AttachmentView, String> {
    attach::reset_to_rules(
        &Store::new(data_dir()),
        Path::new(&path),
        &crate::home_dir(),
    )
}

/// Un choix manuel est-il mémorisé pour `path` ? (« Reset to rules » désactivé sinon.)
#[tauri::command]
#[specta::specta]
pub fn has_manual_profile(path: String) -> bool {
    attach::has_manual_profile(&Store::new(data_dir()), Path::new(&path))
}

/// Sélecteur de dossier natif ; `None` si annulé. En mode test, le pont d'interface répond à sa place.
#[tauri::command]
#[specta::specta]
pub async fn choose_folder(app: tauri::AppHandle) -> Option<String> {
    octogit_platform::pick_folder(&app).map(|p| p.to_string_lossy().into_owned())
}

/// Dernier dossier parent d'un clone réussi ; `None` : aucun clone réussi auparavant.
#[tauri::command]
#[specta::specta]
pub fn get_last_clone_parent() -> Option<String> {
    Store::new(data_dir())
        .last_clone_parent()
        .map(|p| p.to_string_lossy().into_owned())
}

/// Le dossier existe et n'est pas vide (un clone y serait refusé) ; lecture seule, avant tout clic sur Clone.
#[tauri::command]
#[specta::specta]
pub fn folder_not_empty(folder: String) -> bool {
    octogit_git::destination_not_empty(Path::new(&folder))
}

/// Clone en cours (un seul à la fois) : l'indicateur d'annulation que `cancel_clone` lève.
#[derive(Default)]
pub struct CloneState(std::sync::Mutex<CloneSlot>);

#[derive(Default)]
pub struct CloneSlot {
    flag: Option<std::sync::Arc<std::sync::atomic::AtomicBool>>,
    /// Instant d'un Cancel reçu hors de tout clone : il ne vaut que pour un clone qui démarre
    /// dans `EARLY_CANCEL_WINDOW` (Cancel arrivé juste avant l'enregistrement du drapeau).
    early_cancel: Option<std::time::Instant>,
}

/// Durée pendant laquelle un Cancel reçu hors de tout clone s'applique encore au clone qui démarre.
const EARLY_CANCEL_WINDOW: std::time::Duration = std::time::Duration::from_secs(2);

impl CloneState {
    /// Enregistre le clone qui démarre ; `None` si un clone tourne déjà. Un Cancel récent le lève aussitôt.
    fn begin(&self) -> Option<std::sync::Arc<std::sync::atomic::AtomicBool>> {
        self.begin_at(std::time::Instant::now())
    }

    fn begin_at(
        &self,
        now: std::time::Instant,
    ) -> Option<std::sync::Arc<std::sync::atomic::AtomicBool>> {
        let mut slot = self.0.lock().ok()?;
        if slot.flag.is_some() {
            return None;
        }
        let early = slot
            .early_cancel
            .take()
            .is_some_and(|at| now.saturating_duration_since(at) <= EARLY_CANCEL_WINDOW);
        let flag = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(early));
        slot.flag = Some(flag.clone());
        Some(flag)
    }

    fn cancel(&self) {
        self.cancel_at(std::time::Instant::now());
    }

    fn cancel_at(&self, now: std::time::Instant) {
        if let Ok(mut slot) = self.0.lock() {
            match slot.flag.as_ref() {
                Some(flag) => flag.store(true, std::sync::atomic::Ordering::SeqCst),
                None => slot.early_cancel = Some(now),
            }
        }
    }

    fn end(&self) {
        if let Ok(mut slot) = self.0.lock() {
            slot.flag = None;
            slot.early_cancel = None;
        }
    }
}

#[cfg(test)]
mod clone_state_tests {
    use super::CloneState;
    use std::sync::atomic::Ordering;

    #[test]
    fn demarrer_un_depot_ca_12_a_cancel_before_the_flag_exists_applies_to_the_clone_that_starts() {
        let state = CloneState::default();
        state.cancel();
        let flag = state.begin().unwrap();
        assert!(flag.load(Ordering::SeqCst));
        state.end();
        assert!(!state.begin().unwrap().load(Ordering::SeqCst));
    }

    #[test]
    fn demarrer_un_depot_ca_12_a_stale_cancel_received_outside_any_clone_does_not_cancel_the_next_clone(
    ) {
        use super::EARLY_CANCEL_WINDOW;
        let state = CloneState::default();
        let t0 = std::time::Instant::now();
        state.cancel_at(t0);
        let later = t0 + EARLY_CANCEL_WINDOW + std::time::Duration::from_millis(1);
        assert!(!state.begin_at(later).unwrap().load(Ordering::SeqCst));
    }
}

/// `CloneDialog` : clone `url` dans `folder` avec le profil `profile_id`, puis ouvre le dépôt. La progression part
/// par l'événement `clone-progress` (`CloneProgress`) ; `cancel_clone` l'arrête (`CloneError::Cancelled`).
#[tauri::command]
#[specta::specta]
pub async fn clone_repository(
    app: tauri::AppHandle,
    url: String,
    folder: String,
    profile_id: String,
) -> Result<RepositoryView, CloneError> {
    use std::sync::atomic::Ordering;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let Some(flag) = app.state::<CloneState>().begin() else {
        return Err(CloneError::Other {
            message: "A clone is already running.".to_string(),
        });
    };
    let emitter = app.clone();
    let watched = flag.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        clone::clone_repository_with(
            &Store::new(data_dir()),
            &url,
            Path::new(&folder),
            &profile_id,
            now,
            &crate::home_dir(),
            &mut |progress| {
                let _ = tauri_specta::Event::emit(&progress, &emitter);
            },
            &|| watched.load(Ordering::SeqCst),
        )
    })
    .await;
    app.state::<CloneState>().end();
    result.map_err(|_| CloneError::Other {
        message: "The clone was interrupted.".to_string(),
    })?
}

/// `CloneDialog`, Cancel pendant le clone : arrête `git clone` ; `clone_repository` rend alors
/// `CloneError::Cancelled` et la destination est revenue à son état d'avant. Reçu juste avant l'enregistrement
/// du clone, il s'applique à ce clone.
#[tauri::command]
#[specta::specta]
pub fn cancel_clone(app: tauri::AppHandle) {
    app.state::<CloneState>().cancel();
}

#[tauri::command]
#[specta::specta]
pub fn get_hidden_columns() -> Vec<Column> {
    preferences::hidden_columns(&Store::new(data_dir()))
}

#[tauri::command]
#[specta::specta]
pub fn set_hidden_columns(columns: Vec<Column>) {
    preferences::set_hidden_columns(&Store::new(data_dir()), &columns);
}

/// Largeurs réglées des colonnes refs, auteur, date et SHA, communes à tous les dépôts.
#[tauri::command]
#[specta::specta]
pub fn get_column_widths() -> Vec<ColumnWidth> {
    preferences::column_widths(&Store::new(data_dir()))
}

#[tauri::command]
#[specta::specta]
pub fn set_column_widths(widths: Vec<ColumnWidth>) {
    preferences::set_column_widths(&Store::new(data_dir()), &widths);
}

/// Hauteurs et repli des sections de `BranchSidebar`, communs à tous les dépôts.
#[tauri::command]
#[specta::specta]
pub fn get_section_layout() -> SectionLayoutView {
    preferences::section_layout(&Store::new(data_dir()))
}

/// Mémorise la hauteur (pixels) d'une section ; `None` la remet à son défaut calculé.
#[tauri::command]
#[specta::specta]
pub fn set_section_height(section: String, height: Option<u32>) {
    preferences::set_section_height(&Store::new(data_dir()), &section, height);
}

/// Replie ou déplie une section de `BranchSidebar`.
#[tauri::command]
#[specta::specta]
pub fn set_section_collapsed(section: String, collapsed: bool) {
    preferences::set_section_collapsed(&Store::new(data_dir()), &section, collapsed);
}

/// `BranchSidebar` est-il replié en bande d'icônes ? Commun à tous les dépôts.
#[tauri::command]
#[specta::specta]
pub fn get_panel_collapsed() -> bool {
    Store::new(data_dir()).panel_collapsed()
}

/// Replie ou déplie `BranchSidebar`. Une préférence est une aide : un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_panel_collapsed(collapsed: bool) {
    let _ = Store::new(data_dir()).set_panel_collapsed(collapsed);
}

/// Dossiers repliés de `BranchSidebar` pour le dépôt `path`.
#[tauri::command]
#[specta::specta]
pub fn get_collapsed_folders(path: String) -> Vec<String> {
    Store::new(data_dir()).collapsed_folders(Path::new(&path))
}

/// Replie ou déplie un dossier de `BranchSidebar`. Une préférence est une aide : un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_folder_collapsed(path: String, folder: String, collapsed: bool) {
    let _ = Store::new(data_dir()).set_folder_collapsed(Path::new(&path), &folder, collapsed);
}

/// Largeur du graphe réglée pour le dépôt `path` (pixels) ; `None` : défaut calculé.
#[tauri::command]
#[specta::specta]
pub fn get_graph_width(path: String) -> Option<u32> {
    Store::new(data_dir()).graph_width(Path::new(&path))
}

/// Mémorise la largeur du graphe de `path` ; `None` revient au défaut. Un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_graph_width(path: String, width: Option<u32>) {
    let _ = Store::new(data_dir()).set_graph_width(Path::new(&path), width);
}

/// Profils dans l'ordre de `ProfileSettings`.
#[tauri::command]
#[specta::specta]
pub fn list_profiles() -> Vec<ProfileView> {
    profiles::list(&Store::new(data_dir()))
}

/// Crée (`id` vide) ou met à jour un profil ; rend le profil enregistré et les dépôts rattachés laissés
/// tels quels (réglages locaux changés à la main). Un profil modifié réécrit les autres dépôts conformes.
#[tauri::command]
#[specta::specta]
pub fn save_profile(profile: ProfileView) -> Result<SavedProfileView, String> {
    propagate::save_and_propagate(&Store::new(data_dir()), profile, &crate::home_dir())
}

/// Chemins des dépôts connus rattachés au profil `id` (confirmation de Delete profile).
#[tauri::command]
#[specta::specta]
pub fn list_profile_repositories(id: String) -> Vec<String> {
    propagate::attached_repositories(&Store::new(data_dir()), &id, &crate::home_dir())
        .into_iter()
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

/// Supprime un profil (aucun `.git/config`, clé SSH ni fichier touché) ; rend les profils restants.
#[tauri::command]
#[specta::specta]
pub fn delete_profile(id: String) -> Result<Vec<ProfileView>, String> {
    propagate::delete_profile(&Store::new(data_dir()), &id)
}

/// Déplace un profil d'un rang (`delta` négatif : vers le haut) ; rend la liste dans le nouvel ordre.
#[tauri::command]
#[specta::specta]
pub fn move_profile(id: String, delta: i32) -> Result<Vec<ProfileView>, String> {
    profiles::move_by(&Store::new(data_dir()), &id, delta)
}

/// Détail d'un commit du dépôt `path` (message, auteur, date, signature, fichiers modifiés).
#[tauri::command]
#[specta::specta]
pub async fn get_commit_detail(path: String, id: String) -> Result<CommitDetailView, String> {
    off_main_thread(move || detail::commit_detail(Path::new(&path), &id)).await
}

/// Plage d'un rebase interactif : base (parent de `commit`) et commits de `commit` au sommet de la branche
/// courante, du plus ancien au plus récent. Lecture seule : rien n'est lancé ni écrit.
#[tauri::command]
#[specta::specta]
pub fn read_rebase_plan(path: String, commit: String) -> Result<RebasePlanView, String> {
    rebase_plan::rebase_plan(Path::new(&path), &commit)
}

/// Commits de la plage de `base` au sommet de la branche courante déjà présents sur la branche distante suivie
/// (alerte « déjà poussé » de `InteractiveRebase`). Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn read_pushed_range(
    path: String,
    base: String,
) -> Result<Option<rebase_plan::PushedRangeView>, String> {
    tauri::async_runtime::spawn_blocking(move || rebase_plan::pushed_range(Path::new(&path), &base))
        .await
        .map_err(|_| "The read was interrupted.".to_string())?
}

/// Nombre de commits de `base` au sommet de la branche courante, relu après un rebase interactif. Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn read_range_length(path: String, base: String) -> Result<u32, String> {
    tauri::async_runtime::spawn_blocking(move || rebase_plan::range_length(Path::new(&path), &base))
        .await
        .map_err(|_| "The read was interrupted.".to_string())?
}

/// Start rebase : lance le rebase interactif composé de la branche courante sans éditeur ni fichier todo à éditer.
/// Rend l'arbre et le dépôt relus, et si le rebase reste en cours sur un conflit.
#[tauri::command]
#[specta::specta]
pub async fn start_interactive_rebase(
    path: String,
    base: String,
    branch: String,
    entries: Vec<rebase_plan::TodoEntryView>,
) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        rebase_plan::start_rebase(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &base,
            &branch,
            &entries,
        )
    })
    .await
    .map_err(|_| "The rebase was interrupted.".to_string())?
}

/// Identifiants, dans l'ordre du graphe, des commits du dépôt `path` dont le message complet (résumé et
/// description) contient `query`, sans tenir compte de la casse (`SearchBox`) ; même plage que le graphe.
#[tauri::command]
#[specta::specta]
pub fn search_commit_messages(path: String, query: String) -> Result<Vec<String>, String> {
    octogit_git::search_messages(Path::new(&path), &query, crate::launch::COMMIT_LIMIT)
        .map_err(|e| e.to_string())
}

/// Diff du fichier `file` dans le commit `commit` du dépôt `path` (`DiffView`, mode commit), en lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn commit_file_diff(
    path: String,
    commit: String,
    file: String,
) -> Result<detail::FileDiffView, String> {
    off_main_thread(move || detail::commit_file_diff(Path::new(&path), &commit, &file)).await
}

/// Surveillance en cours de l'arbre de travail du dépôt ouvert (un seul à la fois).
#[derive(Default)]
pub struct WatchState(std::sync::Mutex<Option<octogit_git::WorkingTreeWatcher>>);

/// Fichiers non indexés et indexés du dépôt `path` (`WorkingChanges`, compteur de la ligne WIP).
#[tauri::command]
#[specta::specta]
pub async fn get_working_tree(path: String) -> Result<WorkingTreeView, String> {
    off_main_thread(move || working_tree::working_tree(Path::new(&path))).await
}

/// Mise en page du graphe de `path`, avec (`wip`) ou sans la lane de la courante réservée pour la ligne WIP :
/// appelée par `History` quand la ligne WIP apparaît ou disparaît.
#[tauri::command]
#[specta::specta]
pub async fn get_graph(path: String, wip: bool) -> Result<Vec<launch::CommitView>, String> {
    off_main_thread(move || {
        launch::graph_view(Path::new(&path), wip)
            .ok_or_else(|| "Could not read repository.".to_string())
    })
    .await
}

/// Stage all : tout l'arbre de travail passe dans l'index ; rend le nouvel état.
#[tauri::command]
#[specta::specta]
pub fn stage_all(path: String) -> Result<WorkingTreeView, String> {
    working_tree::stage_all(Path::new(&path))
}

/// Unstage all : l'index revient à `HEAD` ; rend le nouvel état.
#[tauri::command]
#[specta::specta]
pub fn unstage_all(path: String) -> Result<WorkingTreeView, String> {
    working_tree::unstage_all(Path::new(&path))
}

/// Diff du fichier `file` dans l'arbre de travail (`staged` faux) ou dans l'index (`staged` vrai) du dépôt
/// `path` (`DiffView`, modes travail et indexé).
#[tauri::command]
#[specta::specta]
pub async fn working_file_diff(
    path: String,
    file: String,
    staged: bool,
) -> Result<detail::FileDiffView, String> {
    off_main_thread(move || detail::working_file_diff(Path::new(&path), &file, staged)).await
}

/// Stage file (`stage` vrai) ou Unstage file : le fichier entier ; rend le nouvel état.
#[tauri::command]
#[specta::specta]
pub fn move_file(path: String, file: String, stage: bool) -> Result<WorkingTreeView, String> {
    working_tree::move_file(Path::new(&path), &file, stage)
}

/// Stage ou Unstage (`stage`) de lignes choisies de `file` (rangs dans le diff, un bloc : toutes ses
/// lignes) ; rend le nouvel état.
#[tauri::command]
#[specta::specta]
pub fn move_lines(
    path: String,
    file: String,
    lines: Vec<u32>,
    stage: bool,
) -> Result<WorkingTreeView, String> {
    working_tree::move_lines(Path::new(&path), &file, &lines, stage)
}

/// Discard this file : un fichier non indexé retrouve l'index, un fichier non suivi est supprimé ; un fichier
/// du groupe Staged (`staged`) revient à `HEAD` dans l'index et sur le disque ; rend le nouvel état.
#[tauri::command]
#[specta::specta]
pub fn discard_file(path: String, file: String, staged: bool) -> Result<WorkingTreeView, String> {
    working_tree::discard_file(Path::new(&path), &file, staged)
}

/// Discard all : index et arbre de travail reviennent à `HEAD`, les fichiers non suivis sont supprimés, les
/// fichiers ignorés gardés ; rend le nouvel état. L'erreur est la sortie de Git.
#[tauri::command]
#[specta::specta]
pub fn discard_all(path: String) -> Result<WorkingTreeView, String> {
    working_tree::discard_all(Path::new(&path))
}

/// Stash : modifications et fichiers non suivis dans un stash (nommé par `message` s'il est saisi) ;
/// rend l'arbre de travail et le dépôt relus. L'erreur est la sortie de Git.
#[tauri::command]
#[specta::specta]
pub fn stash_changes(path: String, message: Option<String>) -> Result<CommittedView, String> {
    working_tree::stash_changes(Path::new(&path), message.as_deref())
}

/// Pop du stash `stash` (`stash@{n}`), sinon du dernier : le stash est appliqué puis retiré. En conflit, il
/// reste et les fichiers en conflit sont dans l'arbre rendu.
#[tauri::command]
#[specta::specta]
pub fn pop_stash(path: String, stash: Option<String>) -> Result<CommittedView, String> {
    working_tree::pop_stash(Path::new(&path), stash.as_deref())
}

/// Apply du stash `stash` (`stash@{n}`) : il reste dans la liste.
#[tauri::command]
#[specta::specta]
pub fn apply_stash(path: String, stash: String) -> Result<CommittedView, String> {
    working_tree::apply_stash(Path::new(&path), &stash)
}

/// Drop du stash `stash` (`stash@{n}`).
#[tauri::command]
#[specta::specta]
pub fn drop_stash(path: String, stash: String) -> Result<CommittedView, String> {
    working_tree::drop_stash(Path::new(&path), &stash)
}

/// Reset Soft ou Mixed de la branche courante sur `target` (SHA, branche ou `origin/…`) : l'arbre de travail
/// est inchangé, aucun commit n'est créé.
#[tauri::command]
#[specta::specta]
pub fn reset_branch(
    path: String,
    target: String,
    mode: working_tree::ResetModeView,
) -> Result<CommittedView, String> {
    working_tree::reset_branch(Path::new(&path), &target, mode)
}

/// Ce qu'un Hard reset de la branche courante sur `target` ferait perdre (lecture seule).
#[tauri::command]
#[specta::specta]
pub fn preview_reset_hard(
    path: String,
    target: String,
) -> Result<working_tree::ResetLossView, String> {
    working_tree::reset_hard_preview(Path::new(&path), &target)
}

/// Hard reset de la branche courante sur `target` : l'index et les fichiers suivis prennent l'état de `target`,
/// les fichiers non suivis ne bougent pas. Aucun commit n'est créé.
#[tauri::command]
#[specta::specta]
pub fn reset_hard(path: String, target: String) -> Result<CommittedView, String> {
    working_tree::reset_hard(Path::new(&path), &target)
}

/// Cherry-pick de `commit` (SHA, branche ou `origin/…`) sur la branche courante, sans dialogue : le commit créé
/// garde l'auteur d'origine, le committer et la signature sont ceux du `.git/config` local. Rend l'arbre de
/// travail et le dépôt relus, et si le cherry-pick reste en cours sur un conflit. Rien n'est poussé, aucune autre
/// ref ne bouge.
#[tauri::command]
#[specta::specta]
pub async fn cherry_pick(path: String, commit: String) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::cherry_pick_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &commit,
        )
    })
    .await
    .map_err(|_| "The cherry-pick was interrupted.".to_string())?
}

/// Revert de `commit` sur la branche courante, sans dialogue : message par défaut de Git, auteur et committer
/// du `.git/config` local. Rend l'arbre de travail et le dépôt relus, et si le revert reste en cours sur un conflit.
#[tauri::command]
#[specta::specta]
pub async fn revert(path: String, commit: String) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::revert_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &commit,
        )
    })
    .await
    .map_err(|_| "The revert was interrupted.".to_string())?
}

/// Merge de `source` (branche ou `origin/…`) dans `receiving`, la branche courante, sans dialogue : toujours un
/// commit de merge au message par défaut de Git, auteur et committer du `.git/config` local. Rend l'arbre de
/// travail et le dépôt relus, et si le merge reste en cours sur un conflit. Rien n'est poussé, aucune autre ref
/// ne bouge.
#[tauri::command]
#[specta::specta]
pub async fn merge_branch(
    path: String,
    source: String,
    receiving: String,
) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::merge_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &source,
            &receiving,
        )
    })
    .await
    .map_err(|_| "The merge was interrupted.".to_string())?
}

/// Continue de l'opération en cours (merge, rebase, cherry-pick, revert) : commit au message que Git propose, auteur
/// d'origine gardé, committer du `.git/config` local ; refusé si l'identité ne correspond pas au profil ou si un
/// fichier est encore en conflit (l'opération reste en cours). Rend l'arbre de travail et le dépôt relus, et si un
/// rebase s'est arrêté de nouveau sur un conflit.
#[tauri::command]
#[specta::specta]
pub async fn continue_operation(path: String) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::continue_operation_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
        )
    })
    .await
    .map_err(|_| "The operation was interrupted.".to_string())?
}

/// Abort de l'opération en cours : la branche, l'index et l'arbre de travail reviennent comme avant. Rend l'arbre de
/// travail et le dépôt relus.
#[tauri::command]
#[specta::specta]
pub async fn abort_operation(path: String) -> Result<CommittedView, String> {
    tauri::async_runtime::spawn_blocking(move || working_tree::abort_operation(Path::new(&path)))
        .await
        .map_err(|_| "The abort was interrupted.".to_string())?
}

/// L'opération en cours du dépôt (merge, rebase avec son étape, cherry-pick, revert), lue de `.git` : lancée par
/// Octogit ou au terminal, ou `None`.
#[tauri::command]
#[specta::specta]
pub async fn read_operation(path: String) -> Result<Option<OperationStateView>, String> {
    tauri::async_runtime::spawn_blocking(move || working_tree::read_operation(Path::new(&path)))
        .await
        .map_err(|_| "The operation could not be read.".to_string())?
}

/// Fichiers du merge en cours par groupe (Conflicted, Resolved, Auto-merged) ; `theirs_name` : branche fusionnée,
/// `seen` : fichiers vus en conflit à l'ouverture de `ConflictResolver`.
#[tauri::command]
#[specta::specta]
pub async fn list_conflicts(
    path: String,
    theirs_name: String,
    seen: Vec<String>,
) -> Result<ConflictListView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::list_conflicts(Path::new(&path), &theirs_name, &seen)
    })
    .await
    .map_err(|_| "The conflicts could not be read.".to_string())?
}

/// Versions Ours et Theirs d'un fichier en conflit, et l'arbre de travail avec ses marqueurs.
#[tauri::command]
#[specta::specta]
pub async fn read_conflict_file(path: String, file: String) -> Result<ConflictContentView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::read_conflict_file(Path::new(&path), &file)
    })
    .await
    .map_err(|_| "The file could not be read.".to_string())?
}

/// Mark as resolved : `content` est écrit dans le fichier octet pour octet puis indexé ; rend la liste relue.
#[tauri::command]
#[specta::specta]
pub async fn resolve_conflict_file(
    path: String,
    file: String,
    content: String,
    theirs_name: String,
    seen: Vec<String>,
) -> Result<ConflictListView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::resolve_conflict_file(Path::new(&path), &file, &content, &theirs_name, &seen)
    })
    .await
    .map_err(|_| "The file could not be marked as resolved.".to_string())?
}

/// Fichiers d'un Pop ou d'un Apply en conflit par groupe ; `stash` : `stash@{n}` (Theirs), `seen` : fichiers vus.
#[tauri::command]
#[specta::specta]
pub async fn list_stash_conflicts(
    path: String,
    stash: String,
    seen: Vec<String>,
) -> Result<ConflictListView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::list_stash_conflicts(Path::new(&path), &stash, &seen)
    })
    .await
    .map_err(|_| "The conflicts could not be read.".to_string())?
}

/// Mark as resolved d'un fichier d'un Pop ou d'un Apply en conflit ; rend la liste relue.
#[tauri::command]
#[specta::specta]
pub async fn resolve_stash_conflict_file(
    path: String,
    file: String,
    content: String,
    stash: String,
    seen: Vec<String>,
) -> Result<ConflictListView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::resolve_stash_conflict_file(Path::new(&path), &file, &content, &stash, &seen)
    })
    .await
    .map_err(|_| "The file could not be marked as resolved.".to_string())?
}

/// Keep ours, Keep theirs ou Delete sur un fichier non fusionnable (binaire, supprimé d'un côté, renommé) : le
/// fichier entier est écrit ou supprimé selon le choix, puis indexé ; rend la liste relue (celle du Pop ou de
/// l'Apply de `stash` s'il est donné, sinon celle de l'opération en cours, avec `theirs_name`).
#[tauri::command]
#[specta::specta]
pub async fn resolve_unmergeable(
    path: String,
    file: String,
    keep: conflict::KeepView,
    theirs_name: String,
    stash: Option<String>,
    seen: Vec<String>,
) -> Result<ConflictListView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        conflict::resolve_unmergeable(
            Path::new(&path),
            &file,
            keep,
            &theirs_name,
            stash.as_deref(),
            &seen,
        )
    })
    .await
    .map_err(|_| "The file could not be resolved.".to_string())?
}

/// Done d'un Pop ou d'un Apply en conflit : les fichiers résolus sont désindexés, le stash reste dans la liste.
#[tauri::command]
#[specta::specta]
pub async fn finish_stash_conflict(path: String) -> Result<CommittedView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::finish_stash_conflict(Path::new(&path))
    })
    .await
    .map_err(|_| "Done was interrupted.".to_string())?
}

/// Abort d'un Pop ou d'un Apply en conflit : les fichiers touchés reviennent à leur état d'avant, le stash reste.
#[tauri::command]
#[specta::specta]
pub async fn abort_stash_conflict(path: String, stash: String) -> Result<CommittedView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::abort_stash_conflict(Path::new(&path), &stash)
    })
    .await
    .map_err(|_| "The abort was interrupted.".to_string())?
}

/// Open in external editor : ouvre un fichier du dépôt dans l'application par défaut de macOS pour son type.
#[tauri::command]
#[specta::specta]
pub fn open_file_in_default_app(
    app: tauri::AppHandle,
    path: String,
    file: String,
) -> Result<(), String> {
    octogit_platform::open_in_default_app(&app, Path::new(&path), &file)
}

/// Rebase de `receiving`, la branche courante, sur `onto` (branche, `origin/…` ou SHA de commit), sans dialogue :
/// les commits sont rejoués et gardent leur auteur. Rend l'arbre de travail et le dépôt relus, et si le rebase reste
/// en cours sur un conflit.
#[tauri::command]
#[specta::specta]
pub async fn rebase_branch(
    path: String,
    onto: String,
    receiving: String,
) -> Result<OperationOutcomeView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::rebase_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &onto,
            &receiving,
        )
    })
    .await
    .map_err(|_| "The rebase was interrupted.".to_string())?
}

/// Commit des fichiers indexés (ou amend du dernier commit) avec l'identité du `.git/config` local ;
/// rend l'arbre de travail et le dépôt relus. L'erreur est la sortie de Git.
#[tauri::command]
#[specta::specta]
pub async fn commit(
    path: String,
    summary: String,
    description: String,
    amend: bool,
) -> Result<CommittedView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::commit_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &summary,
            &description,
            amend,
        )
    })
    .await
    .map_err(|_| "The commit was interrupted.".to_string())?
}

/// Amend du seul message du dernier commit (`CommitDetail`) : index et arbre de travail intacts, identité
/// du `.git/config` local contrôlée comme pour `commit` ; rend l'arbre de travail et le dépôt relus.
#[tauri::command]
#[specta::specta]
pub async fn amend_message(
    path: String,
    summary: String,
    description: String,
) -> Result<CommittedView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        working_tree::amend_message_checked(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &summary,
            &description,
        )
    })
    .await
    .map_err(|_| "The amend was interrupted.".to_string())?
}

/// Écart actuel entre le `.git/config` local de `path` et son profil (`WorkingChanges` bloqué, badge) ;
/// `None` : conforme ou sans profil. Relu à chaque appel, rien n'est écrit.
#[tauri::command]
#[specta::specta]
pub async fn get_identity_mismatch(path: String) -> Option<attach::MismatchView> {
    off_main_thread(move || {
        attach::current_mismatch(
            &Store::new(data_dir()),
            Path::new(&path),
            &crate::home_dir(),
        )
    })
    .await
}

/// Commits à pousser de `path` et leur classement par rapport au profil rattaché (`PushButton` bloqué, marque
/// des nœuds fautifs du graphe) ; `None` : sans profil ou commits illisibles. Relu à chaque appel, rien n'est écrit.
#[tauri::command]
#[specta::specta]
pub async fn get_push_check(path: String) -> Option<attach::PushCheckView> {
    tauri::async_runtime::spawn_blocking(move || {
        attach::push_check(
            &Store::new(data_dir()),
            Path::new(&path),
            &crate::home_dir(),
        )
    })
    .await
    .ok()
    .flatten()
}

/// Adresse e-mail effective des commits de `path` (`user.email` du `.git/config` local).
#[tauri::command]
#[specta::specta]
pub async fn get_commit_email(path: String) -> Option<String> {
    off_main_thread(move || attach::local_email(Path::new(&path), &crate::home_dir())).await
}

/// Surveille `path` (remplace la surveillance précédente ; un chemin vide l'arrête sans en lancer
/// d'autre, quand plus aucun dépôt n'est ouvert). L'événement `working-tree-changed`
/// (`WorkingTreeChanged`) part à chaque changement fait hors d'Octogit. La surveillance est active
/// au retour de la commande.
#[tauri::command]
#[specta::specta]
pub async fn watch_working_tree(app: tauri::AppHandle, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<WatchState>();
        let emitter = app.clone();
        let config_emitter = app.clone();
        let repository_emitter = app.clone();
        let mut slot = state.0.lock().map_err(|_| "Watching failed.".to_string())?;
        working_tree::replace_watch(
            &mut slot,
            &path,
            move |event| {
                let _ = tauri_specta::Event::emit(&event, &emitter);
            },
            move |event| {
                let _ = tauri_specta::Event::emit(&event, &config_emitter);
            },
            move |event| {
                let _ = tauri_specta::Event::emit(&event, &repository_emitter);
            },
        )
    })
    .await
    .map_err(|_| "Watching was interrupted.".to_string())?
}

/// Fetch automatique de `path` en tâche de fond (sans bloquer l'interface), puis relecture du dépôt s'il a changé.
#[tauri::command]
#[specta::specta]
pub async fn fetch_repository(
    path: String,
) -> Result<Option<RepositoryView>, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || fetch::fetch_repository(Path::new(&path)))
        .await
        .map_err(|_| fetch::FetchFailureView::from("Fetch was interrupted.".to_string()))?
}

/// Fetch All de `SyncButton` (tous les remotes, avec prune) en tâche de fond, puis relecture du dépôt s'il a changé.
/// L'échec distingue le réseau coupé (`offline`) des autres échecs (`failed`).
#[tauri::command]
#[specta::specta]
pub async fn fetch_all_repository(
    path: String,
) -> Result<Option<RepositoryView>, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || fetch::fetch_all_repository(Path::new(&path)))
        .await
        .map_err(|_| fetch::FetchFailureView::from("Fetch was interrupted.".to_string()))?
}

/// Pull de `SyncButton` (`rebase` : Pull (rebase), sinon Pull (fast-forward only)) en tâche de fond, puis
/// relecture du dépôt, et si le Pull (rebase) est resté en cours sur un conflit. L'erreur est un
/// `FetchFailureView` : `kind` `offline` (réseau coupé) ou `failed`, et `message` d'une ligne (divergence, branche
/// non publiée…).
#[tauri::command]
#[specta::specta]
pub async fn pull_repository(
    path: String,
    rebase: bool,
) -> Result<fetch::PullView, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || fetch::pull_repository(Path::new(&path), rebase))
        .await
        .map_err(|_| "Pull was interrupted.".to_string())?
}

/// Checkout d'une branche locale ou d'une `origin/…` (double-clic, sélecteur de `Toolbar`, `RefContextMenu`) en
/// tâche de fond, puis relecture du dépôt. Une locale de même nom sur un autre commit que l'`origin/…` y est remise,
/// sans confirmation. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn checkout_repository(path: String, name: String) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::checkout_repository(Path::new(&path), &name)
    })
    .await
    .map_err(|_| "Checkout was interrupted.".to_string())?
}

/// Verdict sur un nom de branche en cours de saisie (Branch, « Create branch here ») : valide, déjà pris par une
/// branche locale, ou refusé par Git. Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn check_branch_name(
    path: String,
    name: String,
) -> Result<fetch::BranchNameCheckView, String> {
    tauri::async_runtime::spawn_blocking(move || fetch::check_branch_name(Path::new(&path), &name))
        .await
        .map_err(|_| "Branch check was interrupted.".to_string())?
}

/// Crée la branche locale `name` sur le commit `commit` et la rend courante (sans HEAD détachée ni suivi) en
/// tâche de fond, puis relecture du dépôt. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn create_branch_repository(
    path: String,
    name: String,
    commit: String,
) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::create_branch_repository(Path::new(&path), &name, &commit)
    })
    .await
    .map_err(|_| "Branch creation was interrupted.".to_string())?
}

/// Lit ce que « Delete local » de la branche `name` demande (suppression directe ou confirmation). Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn plan_delete_branch(
    path: String,
    name: String,
) -> Result<fetch::DeletePlanView, String> {
    tauri::async_runtime::spawn_blocking(move || fetch::plan_delete_branch(Path::new(&path), &name))
        .await
        .map_err(|_| "Branch check was interrupted.".to_string())?
}

/// Supprime la branche locale `name` (jamais la courante) en tâche de fond, puis relecture du dépôt.
#[tauri::command]
#[specta::specta]
pub async fn delete_branch_repository(
    path: String,
    name: String,
) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::delete_branch_repository(Path::new(&path), &name)
    })
    .await
    .map_err(|_| "Branch deletion was interrupted.".to_string())?
}

/// Renomme la branche locale `from` en `to` (lien de suivi gardé, `origin/…` intacte) en tâche de fond, puis
/// relecture du dépôt. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn rename_branch_repository(
    path: String,
    from: String,
    to: String,
) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::rename_branch_repository(Path::new(&path), &from, &to)
    })
    .await
    .map_err(|_| "Branch rename was interrupted.".to_string())?
}

/// Lit les branches locales qui suivent `origin/<branch>` (confirmation de « Delete from origin »). Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn plan_delete_remote_branch(
    path: String,
    branch: String,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::plan_delete_remote_branch(Path::new(&path), &branch)
    })
    .await
    .map_err(|_| "Branch check was interrupted.".to_string())?
}

/// Supprime `branch` sur `origin` (garde d'identité refait ici) en tâche de fond, puis relecture du dépôt. Les
/// locales qui la suivaient sont gardées et ne suivent plus rien. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn delete_remote_branch_repository(
    path: String,
    branch: String,
) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::delete_remote_branch_repository(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &branch,
        )
    })
    .await
    .map_err(|_| "Delete from origin was interrupted.".to_string())?
}

/// Verdict sur un nom de tag en cours de saisie (Create tag) : valide, déjà pris par un tag local, ou refusé par
/// Git. Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn check_tag_name(path: String, name: String) -> Result<fetch::TagNameCheckView, String> {
    tauri::async_runtime::spawn_blocking(move || fetch::check_tag_name(Path::new(&path), &name))
        .await
        .map_err(|_| "Tag check was interrupted.".to_string())?
}

/// Crée le tag `name` sur le commit `commit` (annoté si `message` est renseigné) en tâche de fond, puis relecture
/// du dépôt. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn create_tag_repository(
    path: String,
    name: String,
    commit: String,
    message: Option<String>,
) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::create_tag_repository(Path::new(&path), &name, &commit, message.as_deref())
    })
    .await
    .map_err(|_| "Tag creation was interrupted.".to_string())?
}

/// Le tag `name` est-il sur `origin` ? (texte de la confirmation de Delete tag). Lecture réseau seule ; `origin`
/// injoignable : erreur d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn tag_on_origin(path: String, name: String) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || fetch::tag_on_origin(Path::new(&path), &name))
        .await
        .map_err(|_| "Tag check was interrupted.".to_string())?
}

/// Push tag en tâche de fond (garde d'identité refait ici), puis relecture du dépôt. L'erreur est un
/// `FetchFailureView` : `kind` `offline` ou `failed`, et `message` d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn push_tag_repository(
    path: String,
    name: String,
) -> Result<RepositoryView, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::push_tag_repository(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &name,
        )
    })
    .await
    .map_err(|_| "Push tag was interrupted.".to_string())?
}

/// Delete tag en tâche de fond : sur `origin` s'il y est (garde d'identité refait ici), puis en local, puis
/// relecture du dépôt. L'erreur est un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn delete_tag_repository(path: String, name: String) -> Result<RepositoryView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::delete_tag_repository(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &name,
        )
    })
    .await
    .map_err(|_| "Delete tag was interrupted.".to_string())?
}

/// Push de `PushButton` en tâche de fond, puis relecture du dépôt. L'erreur est un `FetchFailureView` : `kind`
/// `offline` ou `failed`, et `message` d'une ligne (distante en avance, pas d'`origin`…).
#[tauri::command]
#[specta::specta]
pub async fn push_repository(path: String) -> Result<RepositoryView, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::push_repository(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
        )
    })
    .await
    .map_err(|_| "Push was interrupted.".to_string())?
}

/// Remotes proposés par `PushButton` pour une branche « Not published » d'un dépôt sans `origin` et avec au moins
/// un remote ; liste vide sinon (le clic garde le comportement de `push_repository`). Lecture seule.
#[tauri::command]
#[specta::specta]
pub async fn list_push_remotes(path: String) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || fetch::push_remote_choices(Path::new(&path)))
        .await
        .unwrap_or_default()
}

/// Push de `PushButton` vers le remote choisi dans la liste (même nom de branche, devient suivie), en tâche de
/// fond, puis relecture du dépôt. Mêmes gardes d'identité que `push_repository`, calculés pour ce remote.
#[tauri::command]
#[specta::specta]
pub async fn push_repository_to(
    path: String,
    remote: String,
) -> Result<RepositoryView, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::push_repository_to(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &remote,
        )
    })
    .await
    .map_err(|_| "Push was interrupted.".to_string())?
}

/// Réécriture locale de commits déjà poussés sur la branche courante de `path` (`PushButton` « Force push »,
/// nombre de commits de sa barre d'avertissement), ou `None`. Relue à chaque appel, rien n'est écrit.
#[tauri::command]
#[specta::specta]
pub async fn get_force_push_check(path: String) -> Option<fetch::ForcePushView> {
    tauri::async_runtime::spawn_blocking(move || fetch::force_push_check(Path::new(&path)))
        .await
        .ok()
        .flatten()
}

/// Force push de `PushButton` en tâche de fond (`--force-with-lease` avec `expected`, le commit de la ref de suivi
/// lu au premier clic), puis relecture du dépôt. Le refus du bail est la valeur `refused` ; les autres échecs sont un
/// `FetchFailureView` : `kind` `offline` ou `failed`, et `message` d'une ligne, suivi de la sortie brute de Git.
#[tauri::command]
#[specta::specta]
pub async fn force_push_repository(
    path: String,
    expected: String,
) -> Result<fetch::ForcePushOutcomeView, fetch::FetchFailureView> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::force_push_repository(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
            &expected,
        )
    })
    .await
    .map_err(|_| "Force push was interrupted.".to_string())?
}

/// « Fix commit identity » de `PushButton` en tâche de fond : réécrit les commits à pousser fautifs (garde de
/// l'identité du dépôt refait ici), puis rend le dépôt relu. Des modifications non commitées donnent la valeur
/// `refused` ; les autres refus sont un message d'une ligne.
#[tauri::command]
#[specta::specta]
pub async fn fix_commit_identity(path: String) -> Result<fetch::FixCommitIdentityView, String> {
    tauri::async_runtime::spawn_blocking(move || {
        fetch::fix_commit_identity(
            &Store::new(data_dir()),
            &crate::home_dir(),
            Path::new(&path),
        )
    })
    .await
    .map_err(|_| "Fix commit identity was interrupted.".to_string())?
}

/// Action par défaut de `SyncButton`, commune à tous les dépôts (Fetch All au premier lancement).
#[tauri::command]
#[specta::specta]
pub fn get_sync_action() -> SyncAction {
    preferences::sync_action(&Store::new(data_dir()))
}

/// Mémorise l'action par défaut de `SyncButton`. Un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_sync_action(action: SyncAction) {
    preferences::set_sync_action(&Store::new(data_dir()), action);
}

/// Affichage du diff d'un fichier de commit, commun à tous les dépôts (unifié au premier lancement).
#[tauri::command]
#[specta::specta]
pub fn get_diff_layout() -> DiffLayout {
    preferences::diff_layout(&Store::new(data_dir()))
}

/// Mémorise l'affichage du diff d'un fichier de commit. Un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_diff_layout(layout: DiffLayout) {
    preferences::set_diff_layout(&Store::new(data_dir()), layout);
}

/// Thème de l'interface, commun à tous les dépôts (System au premier lancement).
#[tauri::command]
#[specta::specta]
pub fn get_theme() -> Theme {
    preferences::theme(&Store::new(data_dir()))
}

/// Mémorise le thème de l'interface. Un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_theme(theme: Theme) {
    preferences::set_theme(&Store::new(data_dir()), theme);
}

/// Palettes du thème sombre et du thème clair, communes à tous les dépôts (Neon au premier lancement).
#[tauri::command]
#[specta::specta]
pub fn get_palettes() -> Palettes {
    preferences::palettes(&Store::new(data_dir()))
}

/// Mémorise les palettes des deux thèmes.
#[tauri::command]
#[specta::specta]
pub fn set_palettes(palettes: Palettes) -> Result<(), String> {
    preferences::set_palettes(&Store::new(data_dir()), palettes)
}

/// Palettes personnelles, dans l'ordre de leur création.
#[tauri::command]
#[specta::specta]
pub fn list_custom_palettes() -> Vec<CustomPaletteView> {
    palettes::list(&Store::new(data_dir()))
}

/// Crée (`id` vide) ou met à jour une palette personnelle ; rend la palette enregistrée.
#[tauri::command]
#[specta::specta]
pub fn save_custom_palette(palette: CustomPaletteView) -> Result<CustomPaletteView, String> {
    palettes::save(&Store::new(data_dir()), palette)
}

/// Écrit `text` dans le fichier choisi au sélecteur natif, `name` proposé ; annulé, n'écrit rien. En mode test, le pont
/// écrit dans le fichier donné par le test.
#[tauri::command]
#[specta::specta]
pub async fn export_palette(
    app: tauri::AppHandle,
    name: String,
    text: String,
) -> Result<(), String> {
    match octogit_platform::pick_json_destination(&app, &name) {
        Some(path) => palettes::write_file(&path, &text),
        None => Ok(()),
    }
}

/// Texte du fichier choisi au sélecteur natif, au plus 1 Mo ; `None` si annulé. En mode test, le pont lit le fichier donné
/// par le test.
#[tauri::command]
#[specta::specta]
pub async fn import_palette(app: tauri::AppHandle) -> Result<Option<String>, String> {
    octogit_platform::pick_json_file(&app)
        .map(|path| palettes::read_file(&path))
        .transpose()
}

/// Supprime une palette personnelle.
#[tauri::command]
#[specta::specta]
pub fn delete_custom_palette(id: String) -> Result<(), String> {
    palettes::delete(&Store::new(data_dir()), &id)
}

/// Case Halo (lueur du thème sombre), commune à tous les dépôts (cochée au premier lancement).
#[tauri::command]
#[specta::specta]
pub fn get_halo() -> bool {
    preferences::halo(&Store::new(data_dir()))
}

/// Mémorise l'état de la case Halo. Un échec d'écriture est ignoré.
#[tauri::command]
#[specta::specta]
pub fn set_halo(halo: bool) {
    preferences::set_halo(&Store::new(data_dir()), halo);
}

/// Sélecteur de fichier natif ouvert dans le dossier SSH ; `None` si annulé. En mode test, le pont répond à sa place.
#[tauri::command]
#[specta::specta]
pub async fn choose_ssh_key(app: tauri::AppHandle) -> Option<String> {
    octogit_platform::pick_file(&app, &crate::ssh_dir()).map(|p| p.to_string_lossy().into_owned())
}

/// Chemin et empreinte d'une clé privée ; écrit le `.pub` manquant quand aucune passphrase n'est nécessaire.
#[tauri::command]
#[specta::specta]
pub fn inspect_ssh_key(path: String) -> Result<SshKeyView, String> {
    ssh_keys::inspect(&path, &*crate::passphrase_store())
}

/// Passphrase d'une clé protégée sans `.pub`, saisie une fois : écrit le `.pub`, garde la passphrase dans le trousseau.
#[tauri::command]
#[specta::specta]
pub fn unlock_ssh_key(path: String, passphrase: String) -> Result<SshKeyView, String> {
    ssh_keys::unlock(&path, &passphrase, &*crate::passphrase_store())
}

/// Fichier proposé par Generate ed25519… pour le profil `name`.
#[tauri::command]
#[specta::specta]
pub fn propose_ssh_key(name: String) -> String {
    ssh_keys::propose(&crate::ssh_dir(), &name)
}

/// Génère la clé ed25519 du profil `name` ; la passphrase (facultative) va dans le trousseau.
#[tauri::command]
#[specta::specta]
pub fn generate_ssh_key(name: String, passphrase: String) -> Result<SshKeyView, String> {
    ssh_keys::generate(
        &crate::ssh_dir(),
        &name,
        &passphrase,
        &*crate::passphrase_store(),
    )
}

/// Test de connexion : `ssh -T git@github.com` avec la seule clé `path`, interrompu à 10 s.
#[tauri::command]
#[specta::specta]
pub async fn test_ssh_connection(path: String) -> Result<ConnectionTestView, String> {
    tauri::async_runtime::spawn_blocking(move || match octogit_platform::ssh_program() {
        Ok(ssh) => ssh_keys::test_connection(
            ssh.as_os_str(),
            &path,
            &*crate::passphrase_store(),
            octogit_identity::ssh::TEST_TIMEOUT,
        ),
        Err(message) => ConnectionTestView {
            status: ssh_keys::ConnectionStatus::Failed,
            message: format!("Test failed: {message}"),
        },
    })
    .await
    .map_err(|_| "The connection test was interrupted.".to_string())
}

/// Copie la clé publique de la clé `path` (une ligne) dans le presse-papiers.
#[tauri::command]
#[specta::specta]
pub fn copy_public_key(app: tauri::AppHandle, path: String) -> Result<(), String> {
    octogit_platform::write_clipboard(&app, &ssh_keys::public_key(&path)?)
}
