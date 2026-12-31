//! Pont de test de `pnpm dev:web` : exécute une vraie commande du crate `app`.
//! Usage : `octogit-bridge <commande>` ; arguments en JSON sur l'entrée standard,
//! résultat en JSON sur la sortie standard. Données dans `OCTOGIT_DATA_DIR`.
//! Code de sortie 3 : la commande a rendu une erreur métier (JSON sur la sortie standard).
//! `choose_folder`, `choose_ssh_key`, `export_palette`, `import_palette` (fenêtres natives) et `copy_public_key`
//! (presse-papiers) n'existent pas ici : l'interface de test répond à leur place.
//! Dossier SSH : `OCTOGIT_SSH_DIR`, sinon `<données>/ssh`.

use std::io::Read;

use serde::Deserialize;

/// Les commandes de lecture sont asynchrones (hors du fil principal) : le pont attend leur résultat.
fn wait<F: std::future::Future>(future: F) -> F::Output {
    tauri::async_runtime::block_on(future)
}

#[derive(Deserialize)]
struct ColumnsArgs {
    columns: Vec<octogit_app::preferences::Column>,
}

#[derive(Deserialize)]
struct WidthsArgs {
    widths: Vec<octogit_app::preferences::ColumnWidth>,
}

#[derive(Deserialize)]
struct UrlArgs {
    url: String,
}

#[derive(Deserialize)]
struct OpenArgs {
    path: String,
}

#[derive(Deserialize)]
struct WorktreeArgs {
    path: String,
    worktree: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct DeleteWorktreeArgs {
    path: String,
    worktree: String,
    branch: Option<String>,
    delete_branch: bool,
}

#[derive(Deserialize)]
struct GraphArgs {
    path: String,
    wip: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LocateArgs {
    old_path: String,
    new_path: String,
}

#[derive(Deserialize)]
struct CloneFolderArgs {
    folder: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CloneArgs {
    url: String,
    folder: String,
    profile_id: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AttachArgs {
    path: String,
    profile_id: String,
}

#[derive(Deserialize)]
struct FolderArgs {
    path: String,
    folder: String,
    collapsed: bool,
}

#[derive(Deserialize)]
struct GraphWidthArgs {
    path: String,
    width: Option<u32>,
}

#[derive(Deserialize)]
struct SectionHeightArgs {
    section: String,
    height: Option<u32>,
}

#[derive(Deserialize)]
struct SectionCollapsedArgs {
    section: String,
    collapsed: bool,
}

#[derive(Deserialize)]
struct PanelCollapsedArgs {
    collapsed: bool,
}

#[derive(Deserialize)]
struct PullArgs {
    path: String,
    rebase: bool,
}

#[derive(Deserialize)]
struct CheckoutArgs {
    path: String,
    name: String,
}

#[derive(Deserialize)]
struct CheckBranchNameArgs {
    path: String,
    name: String,
}

#[derive(Deserialize)]
struct CreateBranchArgs {
    path: String,
    name: String,
    commit: String,
}

#[derive(Deserialize)]
struct CreateTagArgs {
    path: String,
    name: String,
    commit: String,
    message: Option<String>,
}

#[derive(Deserialize)]
struct RemoteBranchArgs {
    path: String,
    branch: String,
}

#[derive(Deserialize)]
struct RenameBranchArgs {
    path: String,
    from: String,
    to: String,
}

#[derive(Deserialize)]
struct PushToArgs {
    path: String,
    remote: String,
}

#[derive(Deserialize)]
struct ForcePushArgs {
    path: String,
    expected: String,
}

#[derive(Deserialize)]
struct DiffLayoutArgs {
    layout: octogit_app::preferences::DiffLayout,
}

#[derive(Deserialize)]
struct ThemeArgs {
    theme: octogit_app::preferences::Theme,
}

#[derive(Deserialize)]
struct PalettesArgs {
    palettes: octogit_app::preferences::Palettes,
}

#[derive(Deserialize)]
struct CustomPaletteArgs {
    palette: octogit_app::palettes::CustomPaletteView,
}

#[derive(Deserialize)]
struct PaletteFileArgs {
    path: std::path::PathBuf,
    text: String,
}

#[derive(Deserialize)]
struct HaloArgs {
    halo: bool,
}

#[derive(Deserialize)]
struct SyncActionArgs {
    action: octogit_app::preferences::SyncAction,
}

#[derive(Deserialize)]
struct CommitArgs {
    path: String,
    summary: String,
    description: String,
    amend: bool,
}

#[derive(Deserialize)]
struct ResetArgs {
    path: String,
    target: String,
    mode: octogit_app::working_tree::ResetModeView,
}

#[derive(Deserialize)]
struct ResetHardArgs {
    path: String,
    target: String,
}

#[derive(Deserialize)]
struct PickArgs {
    path: String,
    commit: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ConflictArgs {
    path: String,
    #[serde(default)]
    theirs_name: String,
    #[serde(default)]
    seen: Vec<String>,
    #[serde(default)]
    file: String,
    #[serde(default)]
    content: String,
    #[serde(default)]
    stash: Option<String>,
    #[serde(default)]
    keep: Option<octogit_app::conflict::KeepView>,
}

#[derive(Deserialize)]
struct IntegrateArgs {
    path: String,
    #[serde(default)]
    source: Option<String>,
    #[serde(default)]
    onto: Option<String>,
    receiving: String,
}

#[derive(Deserialize)]
struct StashArgs {
    path: String,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    stash: Option<String>,
}

#[derive(Deserialize)]
struct AmendMessageArgs {
    path: String,
    summary: String,
    description: String,
}

#[derive(Deserialize)]
struct RebasePlanArgs {
    path: String,
    commit: String,
}

#[derive(Deserialize)]
struct PushedRangeArgs {
    path: String,
    base: String,
}

#[derive(Deserialize)]
struct StartRebaseArgs {
    path: String,
    base: String,
    branch: String,
    entries: Vec<octogit_app::rebase_plan::TodoEntryView>,
}

#[derive(Deserialize)]
struct DetailArgs {
    path: String,
    id: String,
}

#[derive(Deserialize)]
struct SearchArgs {
    path: String,
    query: String,
}

#[derive(Deserialize)]
struct FileDiffArgs {
    path: String,
    commit: String,
    file: String,
}

#[derive(Deserialize)]
struct WorkingFileArgs {
    path: String,
    file: String,
    #[serde(default)]
    staged: bool,
    #[serde(default)]
    stage: bool,
    #[serde(default)]
    lines: Vec<u32>,
}

#[derive(Deserialize)]
struct SaveProfileArgs {
    profile: octogit_app::profiles::ProfileView,
}

#[derive(Deserialize)]
struct IdArgs {
    id: String,
}

#[derive(Deserialize)]
struct MoveProfileArgs {
    id: String,
    delta: i32,
}

#[derive(Deserialize)]
struct KeyPathArgs {
    path: String,
}

#[derive(Deserialize)]
struct UnlockArgs {
    path: String,
    passphrase: String,
}

#[derive(Deserialize)]
struct NameArgs {
    name: String,
}

#[derive(Deserialize)]
struct GenerateArgs {
    name: String,
    passphrase: String,
}

/// Dossier SSH du pont : `OCTOGIT_SSH_DIR`, sinon `ssh/` sous le dossier de données (ignoré par Git
/// en développement). Le pont n'écrit jamais dans le vrai `~/.ssh`.
fn bridge_ssh_dir() -> std::path::PathBuf {
    match std::env::var_os("OCTOGIT_SSH_DIR") {
        Some(dir) => std::path::PathBuf::from(dir),
        None => octogit_app::data_dir().join("ssh"),
    }
}

/// Faux trousseau du pont de test : le pont lance un processus par commande, la mémoire ne survivrait pas.
/// Fichier `<OCTOGIT_DATA_DIR>.keychain-fake.json`, hors du dossier de données (aucune passphrase n'y entre) ;
/// le motif `*.keychain-fake.json` de `.gitignore` empêche Git de le suivre.
/// N'existe que dans cet exemple : l'application livrée utilise toujours `KeychainStore`.
struct FileKeychain(std::path::PathBuf);

impl FileKeychain {
    fn new() -> Self {
        let mut path = octogit_app::data_dir().into_os_string();
        path.push(".keychain-fake.json");
        FileKeychain(path.into())
    }

    fn read(&self) -> std::collections::HashMap<String, String> {
        std::fs::read_to_string(&self.0)
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }
}

impl octogit_platform::PassphraseStore for FileKeychain {
    fn get(&self, key_path: &str) -> Result<Option<String>, String> {
        Ok(self.read().get(key_path).cloned())
    }

    fn set(&self, key_path: &str, passphrase: &str) -> Result<(), String> {
        let mut all = self.read();
        all.insert(key_path.to_string(), passphrase.to_string());
        std::fs::write(
            &self.0,
            serde_json::to_string(&all).map_err(|e| e.to_string())?,
        )
        .map_err(|e| e.to_string())
    }
}

/// Place le faux `ssh` de `fixtures/fake-ssh` en tête du `PATH` de ce processus (et donc de ses
/// sous-processus) : le pont n'appelle jamais le vrai `ssh`. Son journal vaut `<dossier SSH>/fake-ssh.log`
/// sauf `FAKE_SSH_LOG` ; le mode vient de `FAKE_SSH_MODE` (voir `fixtures/fake-ssh/ssh`).
fn fake_ssh_program() -> std::path::PathBuf {
    std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/fake-ssh/ssh")
}

fn put_fake_ssh_first() {
    let fake_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/fake-ssh");
    let mut paths = vec![fake_dir];
    paths.extend(std::env::split_paths(
        &std::env::var_os("PATH").unwrap_or_default(),
    ));
    std::env::set_var("PATH", std::env::join_paths(paths).expect("PATH"));
    if std::env::var_os("FAKE_SSH_LOG").is_none() {
        let _ = std::fs::create_dir_all(bridge_ssh_dir());
        std::env::set_var("FAKE_SSH_LOG", bridge_ssh_dir().join("fake-ssh.log"));
    }
}

/// `octogit-bridge watch_working_tree <dépôt>` : surveille le dépôt jusqu'à la fermeture de l'entrée
/// standard. Une ligne JSON `{"ready":true}` quand la surveillance est active, puis une ligne par
/// événement `working-tree-changed` (sa charge JSON). Le pont lance un processus par commande :
/// celui-ci reste vivant, c'est l'écouteur d'événements du navigateur.
fn watch_working_tree(path: &str) -> ! {
    use std::io::Write;
    fn print(line: String) {
        let mut out = std::io::stdout().lock();
        let _ = writeln!(out, "{line}");
        let _ = out.flush();
    }
    let watcher = octogit_app::working_tree::watch(
        std::path::Path::new(path),
        |event| print(serde_json::to_string(&event).expect("serializable event")),
        // Charge sans `tree` : l'interface y reconnaît `repo-config-changed`.
        |event| print(serde_json::to_string(&event).expect("serializable event")),
        // Marque ajoutée par le pont : sans elle, la charge serait celle de `repo-config-changed`.
        |event| print(serde_json::json!({ "path": event.path, "repository": true }).to_string()),
    );
    match watcher {
        Ok(watcher) => {
            println!("{{\"ready\":true}}");
            let _ = std::io::stdout().flush();
            let mut sink = Vec::new();
            std::io::stdin().read_to_end(&mut sink).ok();
            drop(watcher);
            std::process::exit(0);
        }
        Err(error) => {
            eprintln!("{error}");
            std::process::exit(1);
        }
    }
}

/// Faux ouvreur de pages : échoue avec le message de `OCTOGIT_FAKE_OPEN_FAIL`, sinon journalise l'adresse dans
/// `OCTOGIT_FAKE_OPEN_LOG` (aucun navigateur ne s'ouvre).
fn fake_open(address: &str) -> Result<(), String> {
    if let Some(message) = std::env::var_os("OCTOGIT_FAKE_OPEN_FAIL") {
        return Err(message.to_string_lossy().into_owned());
    }
    if let Some(log) = std::env::var_os("OCTOGIT_FAKE_OPEN_LOG") {
        use std::io::Write;
        let mut file = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(log)
            .map_err(|e| e.to_string())?;
        writeln!(file, "{address}").map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Version installée simulée (`?app_version=` → `OCTOGIT_APP_VERSION`) ; `0.0.0` comme un build local sans tag.
fn installed_version() -> String {
    std::env::var("OCTOGIT_APP_VERSION")
        .ok()
        .filter(|version| !version.is_empty())
        .unwrap_or_else(|| "0.0.0".to_string())
}

/// Le pont de test ne vérifie les releases que si `OCTOGIT_RELEASES_URL` est fixée : sans elle, il ne ferait
/// qu'appeler la vraie API GitHub (jamais dans les tests). L'application livrée garde son défaut.
fn releases_url_set() -> bool {
    std::env::var("OCTOGIT_RELEASES_URL").is_ok_and(|url| !url.is_empty())
}

/// `octogit-bridge watch_updates` : la minuterie de Rust (`OCTOGIT_UPDATE_INTERVAL_MS`) comme dans l'application.
/// Une ligne `{"ready":true}`, puis une ligne JSON (`version`, `url`) par release trouvée, jusqu'à la fermeture de
/// l'entrée standard.
fn watch_updates() -> ! {
    use std::io::Write;
    if releases_url_set() {
        octogit_app::update::spawn_timer(
            installed_version(),
            octogit_update::interval(),
            |update| {
                let mut out = std::io::stdout().lock();
                let _ = writeln!(
                    out,
                    "{}",
                    serde_json::to_string(&update).expect("serializable")
                );
                let _ = out.flush();
            },
        );
    }
    println!("{{\"ready\":true}}");
    let _ = std::io::stdout().flush();
    let mut sink = Vec::new();
    std::io::stdin().read_to_end(&mut sink).ok();
    std::process::exit(0);
}

/// Système simulé par `?test_os=windows|linux` (`OCTOGIT_TEST_OS`) ; le système réel sinon.
fn test_os() -> octogit_platform::Os {
    match std::env::var("OCTOGIT_TEST_OS").as_deref() {
        Ok("windows") => octogit_platform::Os::Windows,
        Ok("linux") => octogit_platform::Os::Linux,
        Ok("macos") => octogit_platform::Os::Macos,
        _ => octogit_platform::Os::current(),
    }
}

fn main() {
    put_fake_ssh_first();
    let command = std::env::args().nth(1).unwrap_or_default();
    if command == "watch_working_tree" {
        watch_working_tree(&std::env::args().nth(2).unwrap_or_default());
    }
    if command == "watch_updates" {
        watch_updates();
    }
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).ok();
    let (json, code) = match command.as_str() {
        "check_data_version" => (
            serde_json::to_string(&octogit_app::data_check::check(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &installed_version(),
            )),
            0,
        ),
        "get_launch_state" => (
            serde_json::to_string(&octogit_app::commands::get_launch_state()),
            0,
        ),
        "recheck_git" => (
            serde_json::to_string(&octogit_app::commands::recheck_git()),
            0,
        ),
        "install_command_line_tools" => match octogit_app::commands::install_command_line_tools() {
            Ok(()) => (serde_json::to_string(&()), 0),
            Err(error) => (serde_json::to_string(&error), 3),
        },
        // Pas de navigateur dans le pont : un faux ouvreur journalise l'adresse (`OCTOGIT_FAKE_OPEN_LOG`) ou
        // échoue avec le message de `OCTOGIT_FAKE_OPEN_FAIL`. Le système simulé vient de `OCTOGIT_TEST_OS`.
        "open_git_install_page" => {
            let result = octogit_platform::open_git_install_page_in(test_os(), &fake_open);
            match result {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(refused) => (
                    serde_json::to_string(&octogit_app::launch::GitInstallRefusal::from(refused)),
                    3,
                ),
            }
        }
        // Vérification des releases : l'adresse de l'API vient de `OCTOGIT_RELEASES_URL`, la version installée de
        // `OCTOGIT_APP_VERSION` (`0.0.0` par défaut) ; l'ouverture de la page passe par le même faux ouvreur.
        // Sans `OCTOGIT_RELEASES_URL` : rien, sans accès réseau.
        "check_update" if !releases_url_set() => (serde_json::to_string(&()), 0),
        "check_update" => match octogit_app::update::check_update(&installed_version()) {
            Ok(update) => (serde_json::to_string(&update), 0),
            Err(message) => (serde_json::to_string(&message), 3),
        },
        "open_release_page" => {
            let args: UrlArgs = serde_json::from_str(&input).expect("arguments { url }");
            match octogit_platform::open_release_page_in(&args.url, &fake_open) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(message) => (serde_json::to_string(&message), 3),
            }
        }
        "open_changelog_link" => {
            let args: UrlArgs = serde_json::from_str(&input).expect("arguments { url }");
            match octogit_platform::open_changelog_link_in(&args.url, &fake_open) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(message) => (serde_json::to_string(&message), 3),
            }
        }
        // Signaler un bug : l'adresse passe par le même faux ouvreur (`OCTOGIT_FAKE_OPEN_LOG`, `OCTOGIT_FAKE_OPEN_FAIL`) ;
        // `check_bug_report_address` sert à la copie, que l'interface range dans `window.__octogitClipboard`.
        "open_bug_report" => {
            let args: UrlArgs = serde_json::from_str(&input).expect("arguments { url }");
            match octogit_platform::open_bug_report_in(&args.url, &fake_open) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(message) => (serde_json::to_string(&message), 3),
            }
        }
        "check_bug_report_address" => {
            let args: UrlArgs = serde_json::from_str(&input).expect("arguments { url }");
            match octogit_platform::check_bug_report_address(&args.url) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(message) => (serde_json::to_string(&message), 3),
            }
        }
        "get_system_description" => (
            serde_json::to_string(&wait(octogit_app::commands::get_system_description())),
            0,
        ),
        "read_git_install_address" => (
            serde_json::to_string(&octogit_platform::git_install_address(test_os())),
            0,
        ),
        "list_recent_repositories" => (
            serde_json::to_string(&octogit_app::commands::list_recent_repositories()),
            0,
        ),
        "open_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match wait(octogit_app::commands::open_repository(args.path)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "open_worktree" | "read_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            let result = if command == "open_worktree" {
                wait(octogit_app::commands::open_worktree(args.path))
            } else {
                wait(octogit_app::commands::read_repository(args.path))
            };
            match result {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "plan_delete_worktree" => {
            let args: WorktreeArgs =
                serde_json::from_str(&input).expect("arguments { path, worktree }");
            match wait(octogit_app::commands::plan_delete_worktree(
                args.path,
                args.worktree,
            )) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "delete_worktree" => {
            let args: DeleteWorktreeArgs = serde_json::from_str(&input)
                .expect("arguments { path, worktree, branch, deleteBranch }");
            match wait(octogit_app::commands::delete_worktree(
                args.path,
                args.worktree,
                args.branch,
                args.delete_branch,
            )) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "locate_repository" => {
            let args: LocateArgs =
                serde_json::from_str(&input).expect("arguments { oldPath, newPath }");
            match octogit_app::commands::locate_repository(args.old_path, args.new_path) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "remove_recent_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::commands::remove_recent_repository(args.path) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "get_last_clone_parent" => (
            serde_json::to_string(&octogit_app::commands::get_last_clone_parent()),
            0,
        ),
        "folder_not_empty" => {
            let args: CloneFolderArgs = serde_json::from_str(&input).expect("arguments { folder }");
            (
                serde_json::to_string(&octogit_app::commands::folder_not_empty(args.folder)),
                0,
            )
        }
        "clone_repository" => {
            let args: CloneArgs =
                serde_json::from_str(&input).expect("arguments { url, folder, profileId }");
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_secs());
            // Le pont lance un processus par commande : la progression et l'annulation passent par deux
            // fichiers du dossier de données (`clone.progress` écrit ici, `clone.cancel` posé par `cancel_clone`).
            let progress_file = octogit_app::data_dir().join("clone.progress");
            let cancel_file = octogit_app::data_dir().join("clone.cancel");
            let _ = std::fs::remove_file(&cancel_file);
            let _ = std::fs::remove_file(&progress_file);
            let result = octogit_app::clone::clone_repository_with(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &args.url,
                std::path::Path::new(&args.folder),
                &args.profile_id,
                now,
                &octogit_app::home_dir(),
                &mut |progress| {
                    let _ = std::fs::write(
                        &progress_file,
                        serde_json::to_string(&progress).expect("serializable progress"),
                    );
                },
                &|| cancel_file.exists(),
            );
            let _ = std::fs::remove_file(&cancel_file);
            let _ = std::fs::remove_file(&progress_file);
            match result {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        // Cancel du clone en cours (autre processus du pont) : pose le fichier que le clone surveille.
        "cancel_clone" => {
            let _ = std::fs::write(octogit_app::data_dir().join("clone.cancel"), "");
            (serde_json::to_string(&()), 0)
        }
        // Dernière progression du clone en cours (`null` : aucune), lue par l'interface de test qui émet
        // l'événement `clone-progress` à la place de Tauri.
        "get_clone_progress" => {
            let text = std::fs::read_to_string(octogit_app::data_dir().join("clone.progress"))
                .ok()
                .filter(|text| !text.is_empty());
            (Ok(text.unwrap_or_else(|| "null".to_string())), 0)
        }
        "overwrite_identity" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::commands::overwrite_identity(args.path) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "import_local_config" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::commands::import_local_config(args.path) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "attach_repository" => {
            let args: AttachArgs =
                serde_json::from_str(&input).expect("arguments { path, profileId }");
            match octogit_app::commands::attach_repository(args.path, args.profile_id) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "choose_profile" => {
            let args: AttachArgs =
                serde_json::from_str(&input).expect("arguments { path, profileId }");
            match octogit_app::commands::choose_profile(args.path, args.profile_id) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "reset_to_rules" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::commands::reset_to_rules(args.path) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "has_manual_profile" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&octogit_app::commands::has_manual_profile(args.path)),
                0,
            )
        }
        "get_hidden_columns" => (
            serde_json::to_string(&octogit_app::commands::get_hidden_columns()),
            0,
        ),
        "set_hidden_columns" => {
            let args: ColumnsArgs = serde_json::from_str(&input).expect("arguments { columns }");
            octogit_app::commands::set_hidden_columns(args.columns);
            (serde_json::to_string(&()), 0)
        }
        "get_column_widths" => (
            serde_json::to_string(&octogit_app::commands::get_column_widths()),
            0,
        ),
        "set_column_widths" => {
            let args: WidthsArgs = serde_json::from_str(&input).expect("arguments { widths }");
            octogit_app::commands::set_column_widths(args.widths);
            (serde_json::to_string(&()), 0)
        }
        "get_section_layout" => (
            serde_json::to_string(&octogit_app::commands::get_section_layout()),
            0,
        ),
        "set_section_height" => {
            let args: SectionHeightArgs =
                serde_json::from_str(&input).expect("arguments { section, height }");
            octogit_app::commands::set_section_height(args.section, args.height);
            (serde_json::to_string(&()), 0)
        }
        "set_section_collapsed" => {
            let args: SectionCollapsedArgs =
                serde_json::from_str(&input).expect("arguments { section, collapsed }");
            octogit_app::commands::set_section_collapsed(args.section, args.collapsed);
            (serde_json::to_string(&()), 0)
        }
        "get_panel_collapsed" => (
            serde_json::to_string(&octogit_app::commands::get_panel_collapsed()),
            0,
        ),
        "set_panel_collapsed" => {
            let args: PanelCollapsedArgs =
                serde_json::from_str(&input).expect("arguments { collapsed }");
            octogit_app::commands::set_panel_collapsed(args.collapsed);
            (serde_json::to_string(&()), 0)
        }
        "get_collapsed_folders" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&octogit_app::commands::get_collapsed_folders(args.path)),
                0,
            )
        }
        "set_folder_collapsed" => {
            let args: FolderArgs =
                serde_json::from_str(&input).expect("arguments { path, folder, collapsed }");
            octogit_app::commands::set_folder_collapsed(args.path, args.folder, args.collapsed);
            (serde_json::to_string(&()), 0)
        }
        "get_graph_width" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&octogit_app::commands::get_graph_width(args.path)),
                0,
            )
        }
        "set_graph_width" => {
            let args: GraphWidthArgs =
                serde_json::from_str(&input).expect("arguments { path, width }");
            octogit_app::commands::set_graph_width(args.path, args.width);
            (serde_json::to_string(&()), 0)
        }
        "get_commit_detail" => {
            let args: DetailArgs = serde_json::from_str(&input).expect("arguments { path, id }");
            match wait(octogit_app::commands::get_commit_detail(args.path, args.id)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_rebase_plan" => {
            let args: RebasePlanArgs =
                serde_json::from_str(&input).expect("arguments { path, commit }");
            match octogit_app::commands::read_rebase_plan(args.path, args.commit) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_pushed_range" => {
            let args: PushedRangeArgs =
                serde_json::from_str(&input).expect("arguments { path, base }");
            match octogit_app::rebase_plan::pushed_range(
                std::path::Path::new(&args.path),
                &args.base,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_range_length" => {
            let args: PushedRangeArgs =
                serde_json::from_str(&input).expect("arguments { path, base }");
            match octogit_app::rebase_plan::range_length(
                std::path::Path::new(&args.path),
                &args.base,
            ) {
                Ok(count) => (serde_json::to_string(&count), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "start_interactive_rebase" => {
            let args: StartRebaseArgs =
                serde_json::from_str(&input).expect("arguments { path, base, branch, entries }");
            let store = octogit_store::Store::new(octogit_app::data_dir());
            let home = octogit_app::home_dir();
            match octogit_app::rebase_plan::start_rebase(
                &store,
                &home,
                std::path::Path::new(&args.path),
                &args.base,
                &args.branch,
                &args.entries,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "search_commit_messages" => {
            let args: SearchArgs = serde_json::from_str(&input).expect("arguments { path, query }");
            match octogit_app::commands::search_commit_messages(args.path, args.query) {
                Ok(ids) => (serde_json::to_string(&ids), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "commit_file_diff" => {
            let args: FileDiffArgs =
                serde_json::from_str(&input).expect("arguments { path, commit, file }");
            match wait(octogit_app::commands::commit_file_diff(
                args.path,
                args.commit,
                args.file,
            )) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "working_file_diff" | "move_file" | "move_lines" | "discard_file" => {
            let args: WorkingFileArgs =
                serde_json::from_str(&input).expect("arguments { path, file, … }");
            match command.as_str() {
                "working_file_diff" => {
                    match wait(octogit_app::commands::working_file_diff(
                        args.path,
                        args.file,
                        args.staged,
                    )) {
                        Ok(view) => (serde_json::to_string(&view), 0),
                        Err(error) => (serde_json::to_string(&error), 3),
                    }
                }
                other => {
                    let result = match other {
                        "move_file" => {
                            octogit_app::commands::move_file(args.path, args.file, args.stage)
                        }
                        "move_lines" => octogit_app::commands::move_lines(
                            args.path, args.file, args.lines, args.stage,
                        ),
                        _ => octogit_app::commands::discard_file(args.path, args.file, args.staged),
                    };
                    match result {
                        Ok(view) => (serde_json::to_string(&view), 0),
                        Err(error) => (serde_json::to_string(&error), 3),
                    }
                }
            }
        }
        "get_graph" => {
            let args: GraphArgs = serde_json::from_str(&input).expect("arguments { path, wip }");
            match wait(octogit_app::commands::get_graph(args.path, args.wip)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "get_working_tree" | "stage_all" | "unstage_all" | "discard_all" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            let result = match command.as_str() {
                "get_working_tree" => wait(octogit_app::commands::get_working_tree(args.path)),
                "stage_all" => octogit_app::commands::stage_all(args.path),
                "discard_all" => octogit_app::commands::discard_all(args.path),
                _ => octogit_app::commands::unstage_all(args.path),
            };
            match result {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "commit" => {
            let args: CommitArgs = serde_json::from_str(&input)
                .expect("arguments { path, summary, description, amend }");
            // La commande Tauri est asynchrone : le pont appelle directement ce qu'elle délègue.
            match octogit_app::working_tree::commit_checked(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.summary,
                &args.description,
                args.amend,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "stash_changes" | "pop_stash" | "apply_stash" | "drop_stash" => {
            let args: StashArgs =
                serde_json::from_str(&input).expect("arguments { path, message | stash }");
            let stash = || args.stash.clone().expect("argument stash");
            let result = match command.as_str() {
                "stash_changes" => {
                    octogit_app::commands::stash_changes(args.path.clone(), args.message.clone())
                }
                "pop_stash" => {
                    octogit_app::commands::pop_stash(args.path.clone(), args.stash.clone())
                }
                "apply_stash" => octogit_app::commands::apply_stash(args.path.clone(), stash()),
                _ => octogit_app::commands::drop_stash(args.path.clone(), stash()),
            };
            match result {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "reset_branch" => {
            let args: ResetArgs =
                serde_json::from_str(&input).expect("arguments { path, target, mode }");
            match octogit_app::commands::reset_branch(args.path, args.target, args.mode) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "preview_reset_hard" => {
            let args: ResetHardArgs =
                serde_json::from_str(&input).expect("arguments { path, target }");
            match octogit_app::commands::preview_reset_hard(args.path, args.target) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "reset_hard" => {
            let args: ResetHardArgs =
                serde_json::from_str(&input).expect("arguments { path, target }");
            match octogit_app::commands::reset_hard(args.path, args.target) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "cherry_pick" | "revert" => {
            let args: PickArgs = serde_json::from_str(&input).expect("arguments { path, commit }");
            // Les commandes Tauri sont asynchrones : le pont appelle directement ce qu'elles délèguent.
            let store = octogit_store::Store::new(octogit_app::data_dir());
            let home = octogit_app::home_dir();
            let path = std::path::Path::new(&args.path);
            let result = if command == "cherry_pick" {
                octogit_app::working_tree::cherry_pick_checked(&store, &home, path, &args.commit)
            } else {
                octogit_app::working_tree::revert_checked(&store, &home, path, &args.commit)
            };
            match result {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "merge_branch" | "rebase_branch" => {
            let args: IntegrateArgs =
                serde_json::from_str(&input).expect("arguments { path, source | onto, receiving }");
            let store = octogit_store::Store::new(octogit_app::data_dir());
            let home = octogit_app::home_dir();
            let path = std::path::Path::new(&args.path);
            if command == "merge_branch" {
                let source = args.source.as_deref().expect("argument source");
                match octogit_app::working_tree::merge_checked(
                    &store,
                    &home,
                    path,
                    source,
                    &args.receiving,
                ) {
                    Ok(view) => (serde_json::to_string(&view), 0),
                    Err(error) => (serde_json::to_string(&error), 3),
                }
            } else {
                let onto = args.onto.as_deref().expect("argument onto");
                match octogit_app::working_tree::rebase_checked(
                    &store,
                    &home,
                    path,
                    onto,
                    &args.receiving,
                ) {
                    Ok(view) => (serde_json::to_string(&view), 0),
                    Err(error) => (serde_json::to_string(&error), 3),
                }
            }
        }
        "continue_operation" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::working_tree::continue_operation_checked(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "abort_operation" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::working_tree::abort_operation(std::path::Path::new(&args.path)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_operation" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::working_tree::read_operation(std::path::Path::new(&args.path)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "list_conflicts" => {
            let args: ConflictArgs =
                serde_json::from_str(&input).expect("arguments { path, theirsName, seen }");
            match octogit_app::conflict::list_conflicts(
                std::path::Path::new(&args.path),
                &args.theirs_name,
                &args.seen,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_conflict_file" => {
            let args: ConflictArgs =
                serde_json::from_str(&input).expect("arguments { path, file }");
            match octogit_app::conflict::read_conflict_file(
                std::path::Path::new(&args.path),
                &args.file,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "resolve_conflict_file" => {
            let args: ConflictArgs = serde_json::from_str(&input)
                .expect("arguments { path, file, content, theirsName, seen }");
            match octogit_app::conflict::resolve_conflict_file(
                std::path::Path::new(&args.path),
                &args.file,
                &args.content,
                &args.theirs_name,
                &args.seen,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "list_stash_conflicts" => {
            let args: ConflictArgs =
                serde_json::from_str(&input).expect("arguments { path, stash, seen }");
            match octogit_app::conflict::list_stash_conflicts(
                std::path::Path::new(&args.path),
                &args.stash.expect("argument stash"),
                &args.seen,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "resolve_stash_conflict_file" => {
            let args: ConflictArgs = serde_json::from_str(&input)
                .expect("arguments { path, file, content, stash, seen }");
            match octogit_app::conflict::resolve_stash_conflict_file(
                std::path::Path::new(&args.path),
                &args.file,
                &args.content,
                &args.stash.expect("argument stash"),
                &args.seen,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "resolve_unmergeable" => {
            let args: ConflictArgs = serde_json::from_str(&input)
                .expect("arguments { path, file, keep, theirsName, stash, seen }");
            match octogit_app::conflict::resolve_unmergeable(
                std::path::Path::new(&args.path),
                &args.file,
                args.keep.expect("argument keep"),
                &args.theirs_name,
                args.stash.as_deref(),
                &args.seen,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "finish_stash_conflict" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::working_tree::finish_stash_conflict(std::path::Path::new(&args.path))
            {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "abort_stash_conflict" => {
            let args: ConflictArgs =
                serde_json::from_str(&input).expect("arguments { path, stash }");
            match octogit_app::working_tree::abort_stash_conflict(
                std::path::Path::new(&args.path),
                &args.stash.expect("argument stash"),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        // `open_file_in_default_app` : aucune application ne s'ouvre dans le navigateur ; le pont du navigateur
        // demande ici le chemin complet validé (comme la commande réelle) et le range dans `window.__octogitOpened`.
        "openable_path" => {
            let args: ConflictArgs =
                serde_json::from_str(&input).expect("arguments { path, file }");
            match octogit_platform::openable_path(std::path::Path::new(&args.path), &args.file) {
                Ok(full) => (serde_json::to_string(&full.to_string_lossy()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "amend_message" => {
            let args: AmendMessageArgs =
                serde_json::from_str(&input).expect("arguments { path, summary, description }");
            match octogit_app::working_tree::amend_message_checked(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.summary,
                &args.description,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "get_commit_email" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&wait(octogit_app::commands::get_commit_email(args.path))),
                0,
            )
        }
        "get_identity_mismatch" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&wait(octogit_app::commands::get_identity_mismatch(
                    args.path,
                ))),
                0,
            )
        }
        "get_push_check" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            // La commande Tauri est asynchrone : le pont appelle directement ce qu'elle délègue.
            (
                serde_json::to_string(&octogit_app::attach::push_check(
                    &octogit_store::Store::new(octogit_app::data_dir()),
                    std::path::Path::new(&args.path),
                    &octogit_app::home_dir(),
                )),
                0,
            )
        }
        "fetch_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::fetch::fetch_repository(std::path::Path::new(&args.path)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "fetch_all_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::fetch::fetch_all_repository(std::path::Path::new(&args.path)) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "pull_repository" => {
            let args: PullArgs = serde_json::from_str(&input).expect("arguments { path, rebase }");
            match octogit_app::fetch::pull_repository(std::path::Path::new(&args.path), args.rebase)
            {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "checkout_repository" => {
            let args: CheckoutArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::checkout_repository(
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "check_branch_name" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::check_branch_name(
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "create_branch_repository" => {
            let args: CreateBranchArgs =
                serde_json::from_str(&input).expect("arguments { path, name, commit }");
            match octogit_app::fetch::create_branch_repository(
                std::path::Path::new(&args.path),
                &args.name,
                &args.commit,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "plan_delete_branch" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::plan_delete_branch(
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "delete_branch_repository" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::delete_branch_repository(
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "rename_branch_repository" => {
            let args: RenameBranchArgs =
                serde_json::from_str(&input).expect("arguments { path, from, to }");
            match octogit_app::fetch::rename_branch_repository(
                std::path::Path::new(&args.path),
                &args.from,
                &args.to,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "plan_delete_remote_branch" => {
            let args: RemoteBranchArgs =
                serde_json::from_str(&input).expect("arguments { path, branch }");
            match octogit_app::fetch::plan_delete_remote_branch(
                std::path::Path::new(&args.path),
                &args.branch,
            ) {
                Ok(locals) => (serde_json::to_string(&locals), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "delete_remote_branch_repository" => {
            let args: RemoteBranchArgs =
                serde_json::from_str(&input).expect("arguments { path, branch }");
            match octogit_app::fetch::delete_remote_branch_repository(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.branch,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "check_tag_name" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::check_tag_name(std::path::Path::new(&args.path), &args.name) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "create_tag_repository" => {
            let args: CreateTagArgs =
                serde_json::from_str(&input).expect("arguments { path, name, commit, message }");
            match octogit_app::fetch::create_tag_repository(
                std::path::Path::new(&args.path),
                &args.name,
                &args.commit,
                args.message.as_deref(),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "tag_on_origin" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::tag_on_origin(std::path::Path::new(&args.path), &args.name) {
                Ok(on_origin) => (serde_json::to_string(&on_origin), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "push_tag_repository" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::push_tag_repository(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "delete_tag_repository" => {
            let args: CheckBranchNameArgs =
                serde_json::from_str(&input).expect("arguments { path, name }");
            match octogit_app::fetch::delete_tag_repository(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.name,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "push_repository" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::fetch::push_repository(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "list_push_remotes" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&octogit_app::fetch::push_remote_choices(
                    std::path::Path::new(&args.path),
                )),
                0,
            )
        }
        "push_repository_to" => {
            let args: PushToArgs =
                serde_json::from_str(&input).expect("arguments { path, remote }");
            match octogit_app::fetch::push_repository_to(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.remote,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        // Le presse-papiers n'existe pas dans le navigateur : l'interface de test lit la commande ici et la garde.
        "read_install_command" => (
            serde_json::to_string(octogit_app::commands::INSTALL_COMMAND),
            0,
        ),
        "get_force_push_check" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            (
                serde_json::to_string(&octogit_app::fetch::force_push_check(std::path::Path::new(
                    &args.path,
                ))),
                0,
            )
        }
        "force_push_repository" => {
            let args: ForcePushArgs =
                serde_json::from_str(&input).expect("arguments { path, expected }");
            match octogit_app::fetch::force_push_repository(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
                &args.expected,
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "fix_commit_identity" => {
            let args: OpenArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::fetch::fix_commit_identity(
                &octogit_store::Store::new(octogit_app::data_dir()),
                &octogit_app::home_dir(),
                std::path::Path::new(&args.path),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "get_sync_action" => (
            serde_json::to_string(&octogit_app::commands::get_sync_action()),
            0,
        ),
        "set_sync_action" => {
            let args: SyncActionArgs = serde_json::from_str(&input).expect("arguments { action }");
            octogit_app::commands::set_sync_action(args.action);
            (serde_json::to_string(&()), 0)
        }
        "get_diff_layout" => (
            serde_json::to_string(&octogit_app::commands::get_diff_layout()),
            0,
        ),
        "set_diff_layout" => {
            let args: DiffLayoutArgs = serde_json::from_str(&input).expect("arguments { layout }");
            octogit_app::commands::set_diff_layout(args.layout);
            (serde_json::to_string(&()), 0)
        }
        "get_theme" => (
            serde_json::to_string(&octogit_app::commands::get_theme()),
            0,
        ),
        "set_theme" => {
            let args: ThemeArgs = serde_json::from_str(&input).expect("arguments { theme }");
            octogit_app::commands::set_theme(args.theme);
            (serde_json::to_string(&()), 0)
        }
        "get_palettes" => (
            serde_json::to_string(&octogit_app::commands::get_palettes()),
            0,
        ),
        "set_palettes" => {
            let args: PalettesArgs = serde_json::from_str(&input).expect("arguments { palettes }");
            match octogit_app::commands::set_palettes(args.palettes) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "list_custom_palettes" => (
            serde_json::to_string(&octogit_app::commands::list_custom_palettes()),
            0,
        ),
        "save_custom_palette" => {
            let args: CustomPaletteArgs =
                serde_json::from_str(&input).expect("arguments { palette }");
            match octogit_app::commands::save_custom_palette(args.palette) {
                Ok(palette) => (serde_json::to_string(&palette), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "delete_custom_palette" => {
            let args: IdArgs = serde_json::from_str(&input).expect("arguments { id }");
            match octogit_app::commands::delete_custom_palette(args.id) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        // Suite de `export_palette` et d'`import_palette`, une fois le fichier choisi.
        "write_palette_file" => {
            let args: PaletteFileArgs =
                serde_json::from_str(&input).expect("arguments { path, text }");
            match octogit_app::palettes::write_file(&args.path, &args.text) {
                Ok(()) => (serde_json::to_string(&()), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "read_palette_file" => {
            let args: KeyPathArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::palettes::read_file(std::path::Path::new(&args.path)) {
                Ok(text) => (serde_json::to_string(&text), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "get_halo" => (serde_json::to_string(&octogit_app::commands::get_halo()), 0),
        "set_halo" => {
            let args: HaloArgs = serde_json::from_str(&input).expect("arguments { halo }");
            octogit_app::commands::set_halo(args.halo);
            (serde_json::to_string(&()), 0)
        }
        "list_profiles" => (
            serde_json::to_string(&octogit_app::commands::list_profiles()),
            0,
        ),
        "save_profile" => {
            let args: SaveProfileArgs =
                serde_json::from_str(&input).expect("arguments { profile }");
            match octogit_app::commands::save_profile(args.profile) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "list_profile_repositories" => {
            let args: IdArgs = serde_json::from_str(&input).expect("arguments { id }");
            (
                serde_json::to_string(&octogit_app::commands::list_profile_repositories(args.id)),
                0,
            )
        }
        "delete_profile" => {
            let args: IdArgs = serde_json::from_str(&input).expect("arguments { id }");
            match octogit_app::commands::delete_profile(args.id) {
                Ok(views) => (serde_json::to_string(&views), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "move_profile" => {
            let args: MoveProfileArgs =
                serde_json::from_str(&input).expect("arguments { id, delta }");
            match octogit_app::commands::move_profile(args.id, args.delta) {
                Ok(views) => (serde_json::to_string(&views), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "inspect_ssh_key" => {
            let args: KeyPathArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::ssh_keys::inspect(&args.path, &FileKeychain::new()) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "unlock_ssh_key" => {
            let args: UnlockArgs =
                serde_json::from_str(&input).expect("arguments { path, passphrase }");
            match octogit_app::ssh_keys::unlock(&args.path, &args.passphrase, &FileKeychain::new())
            {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        "propose_ssh_key" => {
            let args: NameArgs = serde_json::from_str(&input).expect("arguments { name }");
            (
                serde_json::to_string(&octogit_app::ssh_keys::propose(
                    &bridge_ssh_dir(),
                    &args.name,
                )),
                0,
            )
        }
        "generate_ssh_key" => {
            let args: GenerateArgs =
                serde_json::from_str(&input).expect("arguments { name, passphrase }");
            match octogit_app::ssh_keys::generate(
                &bridge_ssh_dir(),
                &args.name,
                &args.passphrase,
                &FileKeychain::new(),
            ) {
                Ok(view) => (serde_json::to_string(&view), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        // Jamais d'appel réel à GitHub : le pont passe le chemin du faux `ssh` ; l'application livrée
        // lance toujours `/usr/bin/ssh`.
        "test_ssh_connection" => {
            let args: KeyPathArgs = serde_json::from_str(&input).expect("arguments { path }");
            let timeout = std::env::var("OCTOGIT_SSH_TEST_TIMEOUT_MS")
                .ok()
                .and_then(|ms| ms.parse().ok())
                .map(std::time::Duration::from_millis)
                .unwrap_or(octogit_identity::ssh::TEST_TIMEOUT);
            (
                serde_json::to_string(&octogit_app::ssh_keys::test_connection(
                    fake_ssh_program().as_os_str(),
                    &args.path,
                    &FileKeychain::new(),
                    timeout,
                )),
                0,
            )
        }
        // Le presse-papiers n'existe pas dans le navigateur : l'interface de test lit la ligne ici et la garde.
        "read_public_key" => {
            let args: KeyPathArgs = serde_json::from_str(&input).expect("arguments { path }");
            match octogit_app::ssh_keys::public_key(&args.path) {
                Ok(line) => (serde_json::to_string(&line), 0),
                Err(error) => (serde_json::to_string(&error), 3),
            }
        }
        other => {
            eprintln!("unknown command: {other}");
            std::process::exit(2);
        }
    };
    println!("{}", json.expect("serializable result"));
    std::process::exit(code);
}
