//! Intégrations propres à chaque système (macOS, Windows x64, Linux x64) : plugins Tauri, trousseau, données,
//! OpenSSH, contrôle de Git. L'implémentation est choisie à la compilation.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};

use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

/// Plugin `dialog` de Tauri, à enregistrer au démarrage de l'application.
pub fn dialog_plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri_plugin_dialog::init()
}

/// Plugin `clipboard-manager` de Tauri, à enregistrer au démarrage de l'application.
pub fn clipboard_plugin<R: Runtime>() -> TauriPlugin<R> {
    tauri_plugin_clipboard_manager::init()
}

/// Plugin `opener` de Tauri, à enregistrer au démarrage de l'application.
pub fn opener_plugin<R: Runtime>() -> impl tauri::plugin::Plugin<R> {
    tauri_plugin_opener::init()
}

/// Dossier du `git` d'Apple : sans Command Line Tools, c'est un shim qui ouvre lui-même la fenêtre d'installation.
const APPLE_SHIM_DIR: &str = "/usr/bin";

/// Système d'exploitation visé, choisi à la compilation par `Os::current()` ; les fonctions `*_for` et `*_in`
/// le prennent en paramètre pour que les trois systèmes soient testables depuis n'importe lequel.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Os {
    Macos,
    Windows,
    Linux,
}

impl Os {
    pub const fn current() -> Os {
        if cfg!(target_os = "macos") {
            Os::Macos
        } else if cfg!(target_os = "windows") {
            Os::Windows
        } else {
            Os::Linux
        }
    }
}

type Env<'a> = &'a dyn Fn(&str) -> Option<std::ffi::OsString>;

fn process_env(name: &str) -> Option<std::ffi::OsString> {
    std::env::var_os(name)
}

/// Nom du dossier de données dans l'espace de données du système (pas l'identifiant du bundle : les données
/// macOS existantes sont retrouvées).
const DATA_FOLDER: &str = "Octogit";

/// `<espace de données du système>/Octogit`, par l'API de chemins de Tauri (dossier `Data` : macOS
/// `~/Library/Application Support`, Windows `%APPDATA%`, Linux `$XDG_DATA_HOME` ou `~/.local/share`).
fn system_data_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .data_dir()
        .map(|dir| dir.join(DATA_FOLDER))
        .map_err(|e| format!("The data folder of the system could not be found: {e}"))
}

static SYSTEM_DATA_DIR: OnceLock<PathBuf> = OnceLock::new();

/// À appeler une fois au démarrage (`setup`) : résout le dossier de données du système par l'API de
/// chemins de Tauri, que `data_dir` rend ensuite sans `AppHandle`.
pub fn init_data_dir<R: Runtime>(app: &AppHandle<R>) -> Result<(), String> {
    let dir = system_data_dir(app)?;
    let _ = SYSTEM_DATA_DIR.set(dir);
    Ok(())
}

/// `OCTOGIT_DATA_DIR` l'emporte, sinon le dossier du système.
fn data_dir_in(forced: Option<std::ffi::OsString>, system: Option<&Path>) -> PathBuf {
    if let Some(dir) = forced {
        return PathBuf::from(dir);
    }
    system
        .expect("init_data_dir must run at startup, before data_dir")
        .to_path_buf()
}

/// Dossier de données : `OCTOGIT_DATA_DIR`, sinon le dossier `Octogit` de l'espace de données du système
/// (voir `init_data_dir`).
pub fn data_dir() -> PathBuf {
    data_dir_in(
        process_env("OCTOGIT_DATA_DIR"),
        SYSTEM_DATA_DIR.get().map(PathBuf::as_path),
    )
}

/// Dossier personnel : `USERPROFILE` sous Windows, `HOME` ailleurs ; `None` si la variable manque ou est vide
/// (jamais un chemin relatif au dossier courant).
pub fn home_dir_for(os: Os, env: Env) -> Option<PathBuf> {
    env(if os == Os::Windows {
        "USERPROFILE"
    } else {
        "HOME"
    })
    .filter(|value| !value.is_empty())
    .map(PathBuf::from)
}

pub fn home_dir() -> PathBuf {
    home_dir_for(Os::current(), &process_env)
        .expect("the home folder is unknown: HOME (USERPROFILE on Windows) is not set")
}

/// Dossier SSH : `OCTOGIT_SSH_DIR` (tests et pont de test), sinon `.ssh` du dossier personnel.
pub fn ssh_dir_for(os: Os, env: Env) -> Option<PathBuf> {
    if let Some(dir) = env("OCTOGIT_SSH_DIR").filter(|value| !value.is_empty()) {
        return Some(PathBuf::from(dir));
    }
    home_dir_for(os, env).map(|home| home.join(".ssh"))
}

pub fn ssh_dir() -> PathBuf {
    ssh_dir_for(Os::current(), &process_env).expect(
        "the SSH folder is unknown: OCTOGIT_SSH_DIR, or HOME (USERPROFILE on Windows), is not set",
    )
}

/// Outil du client OpenSSH du système.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SshTool {
    Ssh,
    SshKeygen,
}

impl SshTool {
    fn name(self) -> &'static str {
        match self {
            SshTool::Ssh => "ssh",
            SshTool::SshKeygen => "ssh-keygen",
        }
    }
}

/// Dossier OpenSSH de Microsoft : l'`ssh` de Git for Windows n'est jamais utilisé.
const WINDOWS_OPENSSH_DIR: &str = r"C:\Windows\System32\OpenSSH";

/// Chemin de l'outil OpenSSH du système : macOS `/usr/bin`, Windows `System32\OpenSSH`, Linux le `PATH`.
/// `exists` : le fichier existe (injecté pour les tests). Client absent : erreur lisible qui nomme l'outil.
fn openssh_tool_in(
    os: Os,
    tool: SshTool,
    path_var: &std::ffi::OsStr,
    exists: &dyn Fn(&Path) -> bool,
) -> Result<PathBuf, String> {
    let name = tool.name();
    match os {
        Os::Macos => {
            let path = PathBuf::from("/usr/bin").join(name);
            if exists(&path) {
                Ok(path)
            } else {
                Err(format!("{name} was not found at {}.", path.display()))
            }
        }
        Os::Windows => {
            let path = PathBuf::from(format!(r"{WINDOWS_OPENSSH_DIR}\{name}.exe"));
            if exists(&path) {
                Ok(path)
            } else {
                Err(format!(
                    "{name}.exe was not found at {}. Install the OpenSSH client from the optional features of Windows.",
                    path.display()
                ))
            }
        }
        Os::Linux => find_in_path(name, path_var).ok_or_else(|| {
            format!("{name} was not found. Install the OpenSSH client (package openssh-client).")
        }),
    }
}

/// `ssh` du système, résolu au premier usage (jamais au lancement).
pub fn ssh_program() -> Result<PathBuf, String> {
    openssh_tool_in(Os::current(), SshTool::Ssh, &current_path(), &|p| {
        p.is_file()
    })
}

/// `ssh-keygen` du système, résolu au premier usage.
pub fn ssh_keygen_program() -> Result<PathBuf, String> {
    openssh_tool_in(Os::current(), SshTool::SshKeygen, &current_path(), &|p| {
        p.is_file()
    })
}

#[cfg(unix)]
fn is_executable_file(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.metadata()
        .is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn is_executable_file(path: &Path) -> bool {
    path.is_file()
}

/// Premier exécutable `name` des dossiers de `path_var`, comme le ferait le shell (`name.exe` sous Windows).
fn find_in_path(name: &str, path_var: &std::ffi::OsStr) -> Option<PathBuf> {
    let file = if cfg!(windows) {
        format!("{name}.exe")
    } else {
        name.to_string()
    };
    std::env::split_paths(path_var)
        .map(|dir| dir.join(&file))
        .find(|candidate| is_executable_file(candidate))
}

fn current_path() -> std::ffi::OsString {
    std::env::var_os("PATH").unwrap_or_default()
}

/// Vrai si `git --version` réussit. Sous macOS, ne lance jamais le shim d'Apple quand les Command Line Tools
/// manquent (il ouvrirait la fenêtre d'installation sans clic) : `xcode-select -p` est consulté avant, et il
/// n'ouvre rien. Ailleurs, seul `git --version` est lancé.
pub fn git_available() -> bool {
    git_available_in(Os::current(), &current_path(), Path::new(APPLE_SHIM_DIR))
}

fn git_available_in(os: Os, path_var: &std::ffi::OsStr, shim_dir: &Path) -> bool {
    let Some(git) = find_in_path("git", path_var) else {
        return false;
    };
    if os == Os::Macos && git.parent() == Some(shim_dir) {
        let tools_installed = find_in_path("xcode-select", path_var).is_some_and(|tool| {
            std::process::Command::new(tool)
                .arg("-p")
                .env("PATH", path_var)
                .stdin(std::process::Stdio::null())
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status()
                .is_ok_and(|s| s.success())
        });
        if !tools_installed {
            return false;
        }
    }
    std::process::Command::new(git)
        .arg("--version")
        .env("PATH", path_var)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

/// `xcode-select --install` a été refusé : code de retour et sortie brute (affichés par S-55).
#[derive(Debug, Clone, PartialEq)]
pub struct InstallRefused {
    pub code: Option<i32>,
    pub output: String,
}

/// Ouvre l'installation des Command Line Tools d'Apple (`xcode-select --install`, sous-processus).
/// Relancé à chaque appel : une fenêtre annulée se rouvre.
pub fn open_command_line_tools_install() -> Result<(), InstallRefused> {
    open_command_line_tools_install_in(&current_path())
}

fn open_command_line_tools_install_in(path_var: &std::ffi::OsStr) -> Result<(), InstallRefused> {
    let Some(tool) = find_in_path("xcode-select", path_var) else {
        return Err(InstallRefused {
            code: None,
            output: "xcode-select was not found.".to_string(),
        });
    };
    let output = std::process::Command::new(tool)
        .arg("--install")
        .env("PATH", path_var)
        .stdin(std::process::Stdio::null())
        .output()
        .map_err(|e| InstallRefused {
            code: None,
            output: e.to_string(),
        })?;
    if output.status.success() {
        return Ok(());
    }
    let mut text = String::from_utf8_lossy(&output.stdout).into_owned();
    text.push_str(&String::from_utf8_lossy(&output.stderr));
    Err(InstallRefused {
        code: output.status.code(),
        output: text.trim().to_string(),
    })
}

/// Chemin complet d'un fichier existant du dépôt `repo` ; refusé s'il sort du dépôt (`..`, chemin absolu, lien
/// symbolique vers l'extérieur), commence par `-`, n'existe pas ou n'est pas un fichier.
pub fn openable_path(repo: &Path, file: &str) -> Result<PathBuf, String> {
    let refused = || format!("{file} is not a file of the repository.");
    let relative = Path::new(file);
    let plain = !file.is_empty()
        && !file.starts_with('-')
        && relative
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)));
    if !plain {
        return Err(refused());
    }
    let root = repo.canonicalize().map_err(|_| refused())?;
    let full = root.join(relative).canonicalize().map_err(|_| refused())?;
    if full.starts_with(&root) && full.is_file() {
        Ok(full)
    } else {
        Err(refused())
    }
}

/// Ouvre un fichier du dépôt dans l'application par défaut du système pour son type. Erreur d'une ligne sinon.
pub fn open_in_default_app<R: Runtime>(
    app: &AppHandle<R>,
    repo: &Path,
    file: &str,
) -> Result<(), String> {
    let full = openable_path(repo, file)?;
    app.opener()
        .open_path(full.to_string_lossy(), None::<&str>)
        .map_err(|_| format!("{file} could not be opened."))
}

/// Sélecteur de dossier natif ; `None` si l'utilisateur annule. Bloque le fil appelant :
/// à appeler hors du fil principal (commande asynchrone).
pub fn pick_folder<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.dialog()
        .file()
        .blocking_pick_folder()
        .and_then(|path| path.into_path().ok())
}

/// Sélecteur de fichier natif ouvert dans `start_dir` ; `None` si l'utilisateur annule.
/// Même contrainte que `pick_folder` : hors du fil principal.
pub fn pick_file<R: Runtime>(app: &AppHandle<R>, start_dir: &Path) -> Option<PathBuf> {
    let mut dialog = app.dialog().file();
    if start_dir.is_dir() {
        dialog = dialog.set_directory(start_dir);
    }
    dialog
        .blocking_pick_file()
        .and_then(|path| path.into_path().ok())
}

/// Remplace le contenu du presse-papiers par `text`.
pub fn write_clipboard<R: Runtime>(app: &AppHandle<R>, text: &str) -> Result<(), String> {
    app.clipboard()
        .write_text(text.to_string())
        .map_err(|e| format!("The clipboard could not be written: {e}"))
}

/// Ouvre sous le pointeur le menu d'édition natif : Cut, Copy, Paste, Select All (état des entrées et
/// presse-papiers gérés par le système).
pub fn popup_edit_menu<R: Runtime>(window: &tauri::Window<R>) -> Result<(), String> {
    use tauri::menu::{ContextMenu, Menu, PredefinedMenuItem};
    let fail = |e: tauri::Error| format!("The edit menu could not be opened: {e}");
    let cut = PredefinedMenuItem::cut(window, None).map_err(fail)?;
    let copy = PredefinedMenuItem::copy(window, None).map_err(fail)?;
    let paste = PredefinedMenuItem::paste(window, None).map_err(fail)?;
    let select_all = PredefinedMenuItem::select_all(window, None).map_err(fail)?;
    let menu = Menu::with_items(window, &[&cut, &copy, &paste, &select_all]).map_err(fail)?;
    menu.popup(window.clone()).map_err(fail)
}

/// Passphrases de clés SSH, indexées par le chemin de la clé privée. Jamais écrites dans un fichier
/// d'Octogit : en production le trousseau du système (`KeychainStore`) ; en test `MemoryPassphraseStore`.
pub trait PassphraseStore: Send + Sync {
    /// Nom de l'implémentation (`keychain_kind` du système pour le vrai trousseau), vérifié par un test de l'application.
    fn kind(&self) -> &'static str {
        "other"
    }
    fn get(&self, key_path: &str) -> Result<Option<String>, String>;
    fn set(&self, key_path: &str, passphrase: &str) -> Result<(), String>;
}

/// Nom du trousseau de production de chaque système.
pub fn keychain_kind(os: Os) -> &'static str {
    match os {
        Os::Macos => "macos-keychain",
        Os::Windows => "windows-credential-manager",
        Os::Linux => "linux-secret-service",
    }
}

/// Trousseau du système (macOS, Gestionnaire d'identification de Windows, Secret Service sous Linux), par
/// le crate `keyring` dont la fonctionnalité est choisie à la compilation. Non couvert par les tests
/// automatiques (test manuel sur chaque système).
pub struct KeychainStore;

const KEYCHAIN_SERVICE: &str = "Octogit SSH passphrase";

impl PassphraseStore for KeychainStore {
    fn kind(&self) -> &'static str {
        keychain_kind(Os::current())
    }

    fn get(&self, key_path: &str) -> Result<Option<String>, String> {
        let entry = keyring::Entry::new(KEYCHAIN_SERVICE, key_path)
            .map_err(|e| format!("The keychain is unavailable: {e}"))?;
        match entry.get_password() {
            Ok(passphrase) => Ok(Some(passphrase)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(format!("The keychain could not be read: {e}")),
        }
    }

    fn set(&self, key_path: &str, passphrase: &str) -> Result<(), String> {
        keyring::Entry::new(KEYCHAIN_SERVICE, key_path)
            .and_then(|entry| entry.set_password(passphrase))
            .map_err(|e| format!("The passphrase could not be saved in the keychain: {e}"))
    }
}

/// Trousseau en mémoire, pour les tests Rust.
#[derive(Default)]
pub struct MemoryPassphraseStore(Mutex<HashMap<String, String>>);

impl PassphraseStore for MemoryPassphraseStore {
    fn get(&self, key_path: &str) -> Result<Option<String>, String> {
        Ok(self.0.lock().unwrap().get(key_path).cloned())
    }

    fn set(&self, key_path: &str, passphrase: &str) -> Result<(), String> {
        self.0
            .lock()
            .unwrap()
            .insert(key_path.to_string(), passphrase.to_string());
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("octogit-platform-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("repo/sub")).unwrap();
        std::fs::write(dir.join("repo/sub/a.txt"), "a\n").unwrap();
        std::fs::write(dir.join("secret.txt"), "secret\n").unwrap();
        dir
    }

    fn env_of<'a>(
        pairs: &'a [(&'a str, &'a str)],
    ) -> impl Fn(&str) -> Option<std::ffi::OsString> + 'a {
        move |name| {
            pairs
                .iter()
                .find(|(key, _)| *key == name)
                .map(|(_, value)| std::ffi::OsString::from(value))
        }
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_the_data_folder_is_octogit_in_the_data_place_of_tauri() {
        // Le dossier du système vient de l'API de chemins de Tauri (dossier `Data`), suffixé `Octogit`.
        let app = tauri::test::mock_app();
        let from_tauri = app.path().data_dir().unwrap().join("Octogit");
        assert_eq!(system_data_dir(app.handle()), Ok(from_tauri.clone()));
        assert_eq!(from_tauri.file_name().unwrap(), "Octogit");
        #[cfg(target_os = "macos")]
        assert!(
            from_tauri.ends_with("Library/Application Support/Octogit"),
            "{}",
            from_tauri.display()
        );
        assert_eq!(
            data_dir_in(None, Some(&from_tauri)),
            from_tauri,
            "no override: the folder of the system"
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_octogit_data_dir_wins_over_the_folder_of_the_system() {
        assert_eq!(
            data_dir_in(
                Some(std::ffi::OsString::from("/custom")),
                Some(Path::new("/system/Octogit"))
            ),
            PathBuf::from("/custom")
        );
        assert_eq!(
            data_dir_in(Some(std::ffi::OsString::from("/custom")), None),
            PathBuf::from("/custom"),
            "forced: the system folder is not even needed"
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_the_home_is_userprofile_on_windows_and_home_elsewhere() {
        let env = env_of(&[("HOME", "/home/me"), ("USERPROFILE", r"C:\Users\me")]);
        assert_eq!(
            home_dir_for(Os::Windows, &env),
            Some(PathBuf::from(r"C:\Users\me"))
        );
        assert_eq!(
            home_dir_for(Os::Macos, &env),
            Some(PathBuf::from("/home/me"))
        );
        assert_eq!(
            home_dir_for(Os::Linux, &env),
            Some(PathBuf::from("/home/me"))
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_a_missing_or_empty_home_is_unknown_never_a_relative_path() {
        assert_eq!(home_dir_for(Os::Linux, &env_of(&[])), None);
        assert_eq!(home_dir_for(Os::Macos, &env_of(&[("HOME", "")])), None);
        assert_eq!(
            home_dir_for(Os::Windows, &env_of(&[("HOME", "/home/me")])),
            None,
            "Windows reads USERPROFILE only"
        );
        assert_eq!(ssh_dir_for(Os::Linux, &env_of(&[])), None);
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_the_ssh_folder_is_dot_ssh_of_the_profile_unless_overridden()
    {
        let env = env_of(&[("HOME", "/home/me"), ("USERPROFILE", r"C:\Users\me")]);
        assert_eq!(
            ssh_dir_for(Os::Linux, &env),
            Some(PathBuf::from("/home/me/.ssh"))
        );
        assert_eq!(
            ssh_dir_for(Os::Windows, &env),
            Some(PathBuf::from(r"C:\Users\me").join(".ssh"))
        );
        let forced = env_of(&[
            ("OCTOGIT_SSH_DIR", "/keys"),
            ("USERPROFILE", r"C:\Users\me"),
        ]);
        for os in [Os::Macos, Os::Windows, Os::Linux] {
            assert_eq!(
                ssh_dir_for(os, &forced),
                Some(PathBuf::from("/keys")),
                "{os:?}"
            );
        }
    }

    /// Dossier réel dont le `PATH` contient un faux `ssh` (celui de Git for Windows, par exemple), au nom que
    /// `find_in_path` cherche sur l'hôte.
    fn path_with_a_fake_ssh(name: &str) -> (PathBuf, std::ffi::OsString) {
        let dir =
            std::env::temp_dir().join(format!("octogit-platform-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join(if cfg!(windows) { "ssh.exe" } else { "ssh" });
        std::fs::write(&file, "").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        let path = std::env::join_paths([dir.clone()]).unwrap();
        (dir, path)
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_windows_uses_the_openssh_of_system32_never_the_path() {
        let (dir, path) = path_with_a_fake_ssh("windows-path");
        assert!(
            find_in_path("ssh", &path).is_some(),
            "the path really holds an ssh"
        );
        let system32 = PathBuf::from(r"C:\Windows\System32\OpenSSH\ssh.exe");
        // OpenSSH de Microsoft présent : c'est lui, pas l'`ssh` du `PATH`.
        let exists = |p: &Path| p == system32.as_path();
        assert_eq!(
            openssh_tool_in(Os::Windows, SshTool::Ssh, &path, &exists),
            Ok(system32.clone())
        );
        // Absent : erreur, même si le `PATH` contient un `ssh`.
        let error = openssh_tool_in(Os::Windows, SshTool::Ssh, &path, &|_| false).unwrap_err();
        assert!(
            error.starts_with("ssh.exe was not found at C:\\Windows\\System32\\OpenSSH\\ssh.exe."),
            "{error}"
        );
        let error =
            openssh_tool_in(Os::Windows, SshTool::SshKeygen, &path, &|_| false).unwrap_err();
        assert!(error.contains("ssh-keygen.exe"), "{error}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_macos_uses_usr_bin_and_a_missing_client_names_the_tool() {
        assert_eq!(
            openssh_tool_in(
                Os::Macos,
                SshTool::SshKeygen,
                std::ffi::OsStr::new(""),
                &|_| true
            ),
            Ok(PathBuf::from("/usr/bin/ssh-keygen"))
        );
        let error = openssh_tool_in(Os::Macos, SshTool::Ssh, std::ffi::OsStr::new(""), &|_| {
            false
        })
        .unwrap_err();
        assert_eq!(error, "ssh was not found at /usr/bin/ssh.");
    }

    #[cfg(unix)]
    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_linux_takes_ssh_from_the_path_and_a_missing_client_is_a_readable_error(
    ) {
        let bin = fake_bin("openssh", &[("ssh", "exit 0"), ("ssh-keygen", "exit 0")]);
        assert_eq!(
            openssh_tool_in(Os::Linux, SshTool::Ssh, bin.as_os_str(), &|_| false),
            Ok(bin.join("ssh"))
        );
        assert_eq!(
            openssh_tool_in(Os::Linux, SshTool::SshKeygen, bin.as_os_str(), &|_| false),
            Ok(bin.join("ssh-keygen"))
        );
        let _ = std::fs::remove_dir_all(&bin);
        let error = openssh_tool_in(Os::Linux, SshTool::SshKeygen, bin.as_os_str(), &|_| false)
            .unwrap_err();
        assert!(
            error.contains("ssh-keygen") && error.contains("openssh-client"),
            "{error}"
        );
    }

    #[cfg(unix)]
    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_outside_macos_git_is_checked_by_git_version_only() {
        let bin = fake_bin(
            "linux-git",
            &[
                ("git", "echo git version 2.43.0; exit 0"),
                ("xcode-select", "exit 2"),
            ],
        );
        // Même dossier que le « shim » : sous macOS `xcode-select -p` serait lancé et refuserait.
        assert!(git_available_in(Os::Linux, bin.as_os_str(), &bin));
        assert!(git_available_in(Os::Windows, bin.as_os_str(), &bin));
        assert_eq!(calls(&bin), ["git --version", "git --version"]);
        assert!(!git_available_in(Os::Macos, bin.as_os_str(), &bin));
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_3_each_system_has_its_own_keychain_kind() {
        assert_eq!(keychain_kind(Os::Macos), "macos-keychain");
        assert_eq!(keychain_kind(Os::Windows), "windows-credential-manager");
        assert_eq!(keychain_kind(Os::Linux), "linux-secret-service");
        assert_eq!(KeychainStore.kind(), keychain_kind(Os::current()));
        assert_eq!(MemoryPassphraseStore::default().kind(), "other");
    }

    #[cfg(unix)]
    #[test]
    fn resoudre_les_conflits_ca_6_only_an_existing_file_inside_the_repository_can_be_opened() {
        let dir = scratch("open");
        let repo = dir.join("repo");
        let ok = openable_path(&repo, "sub/a.txt").unwrap();
        assert!(ok.ends_with("sub/a.txt"));
        for bad in [
            "../secret.txt",
            "/etc/passwd",
            "-x",
            "",
            "sub/missing.txt",
            "sub",
            "sub/../../secret.txt",
        ] {
            assert!(openable_path(&repo, bad).is_err(), "{bad}");
        }
        std::os::unix::fs::symlink(dir.join("secret.txt"), repo.join("link.txt")).unwrap();
        assert!(
            openable_path(&repo, "link.txt").is_err(),
            "a link out of the repository"
        );
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Dossier de faux binaires : chaque script écrit son nom et ses arguments dans `calls.log`.
    #[cfg(unix)]
    fn fake_bin(name: &str, scripts: &[(&str, &str)]) -> PathBuf {
        use std::os::unix::fs::PermissionsExt;
        let dir =
            std::env::temp_dir().join(format!("octogit-platform-{}-{name}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        for (tool, body) in scripts {
            let file = dir.join(tool);
            std::fs::write(
                &file,
                format!(
                    "#!/bin/sh\necho \"{tool} $*\" >> \"{}/calls.log\"\n{body}\n",
                    dir.display()
                ),
            )
            .unwrap();
            std::fs::set_permissions(&file, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        dir
    }

    #[cfg(unix)]
    fn calls(dir: &Path) -> Vec<String> {
        std::fs::read_to_string(dir.join("calls.log"))
            .unwrap_or_default()
            .lines()
            .map(str::to_string)
            .collect()
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_20_a_path_without_git_means_git_is_absent_and_nothing_is_launched() {
        let bin = fake_bin("nogit", &[("xcode-select", "exit 0")]);
        assert!(!git_available_in(
            Os::Macos,
            bin.as_os_str(),
            Path::new("/usr/bin")
        ));
        assert!(calls(&bin).is_empty());
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_20_the_apple_shim_without_developer_tools_is_never_launched() {
        let bin = fake_bin(
            "shim",
            &[
                ("git", "echo git version 2.39.5; exit 0"),
                ("xcode-select", "[ \"$1\" = \"-p\" ] && exit 2; exit 0"),
            ],
        );
        assert!(!git_available_in(Os::Macos, bin.as_os_str(), &bin));
        assert_eq!(calls(&bin), ["xcode-select -p"], "no git, no --install");
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_25_git_installed_is_available_whatever_its_version() {
        for version in [
            "git version 1.7.1",
            "git version 2.39.5 (Apple Git-154)",
            "git version 9.99.0",
        ] {
            let bin = fake_bin(
                "versions",
                &[
                    ("git", &format!("echo '{version}'; exit 0")),
                    ("xcode-select", "exit 0"),
                ],
            );
            assert!(
                git_available_in(Os::Macos, bin.as_os_str(), Path::new("/usr/bin")),
                "{version}"
            );
            assert!(
                git_available_in(Os::Macos, bin.as_os_str(), &bin),
                "shim with tools: {version}"
            );
            assert!(
                calls(&bin).iter().all(|c| !c.contains("--install")),
                "{version}"
            );
            let _ = std::fs::remove_dir_all(&bin);
        }
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_23_a_git_that_fails_is_not_available() {
        let bin = fake_bin("broken", &[("git", "exit 1")]);
        assert!(!git_available_in(
            Os::Macos,
            bin.as_os_str(),
            Path::new("/usr/bin")
        ));
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_21_the_install_runs_xcode_select_install_each_time() {
        let bin = fake_bin("install", &[("xcode-select", "exit 0")]);
        assert_eq!(open_command_line_tools_install_in(bin.as_os_str()), Ok(()));
        assert_eq!(open_command_line_tools_install_in(bin.as_os_str()), Ok(()));
        assert_eq!(
            calls(&bin),
            ["xcode-select --install", "xcode-select --install"]
        );
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_21_a_refused_install_reports_the_code_and_the_raw_output() {
        let bin = fake_bin(
            "refused",
            &[("xcode-select", "echo 'already installed' >&2; exit 1")],
        );
        assert_eq!(
            open_command_line_tools_install_in(bin.as_os_str()),
            Err(InstallRefused {
                code: Some(1),
                output: "already installed".to_string()
            })
        );
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[test]
    fn the_memory_store_returns_what_was_set_per_key() {
        let store = MemoryPassphraseStore::default();
        assert_eq!(store.get("/k").unwrap(), None);
        store.set("/k", "secret").unwrap();
        assert_eq!(store.get("/k").unwrap().as_deref(), Some("secret"));
        assert_eq!(store.get("/other").unwrap(), None);
    }
}
