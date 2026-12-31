//! Intégrations propres à chaque système (macOS, Windows x64, Linux x64) : plugins Tauri, trousseau, données,
//! OpenSSH, contrôle de Git. L'implémentation est choisie à la compilation.

mod process;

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
    let os = Os::current();
    let registry_path = if os == Os::Windows {
        registry_path_in(&read_registry_path_key, &process_env)
    } else {
        None
    };
    // Les enfants héritent du `PATH` du processus : le relayer ici donne `git` à tous les lancements suivants.
    if let Some(relayed) = relayed_path_for(os, &current_path(), registry_path.clone()) {
        std::env::set_var("PATH", relayed);
    }
    let path = git_search_path_for(os, current_path(), &|| registry_path.clone());
    git_available_in(os, &path, Path::new(APPLE_SHIM_DIR))
}

/// Clé du `PATH` machine dans le registre Windows.
const WINDOWS_MACHINE_ENV_KEY: &str =
    r"HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment";
/// Clé du `PATH` utilisateur dans le registre Windows.
const WINDOWS_USER_ENV_KEY: &str = r"HKCU\Environment";

/// `PATH` où chercher `git` : sous Windows, celui relu dans le registre à chaque appel (un processus déjà lancé ne
/// voit pas le `PATH` mis à jour par l'installateur de Git), le `PATH` du processus si le registre est illisible ;
/// ailleurs, le `PATH` du processus.
fn git_search_path_for(
    os: Os,
    process_path: std::ffi::OsString,
    registry_path: &dyn Fn() -> Option<std::ffi::OsString>,
) -> std::ffi::OsString {
    if os == Os::Windows {
        registry_path().unwrap_or(process_path)
    } else {
        process_path
    }
}

/// `PATH` à donner au processus pour que tous ses lancements de `git` (fetch, commit, stage…) voient Git installé
/// après son démarrage : sous Windows, les dossiers du registre, puis ceux du processus que le registre n'a pas.
/// `None` si rien ne change (autre système, registre illisible, même `PATH`).
fn relayed_path_for(
    os: Os,
    process_path: &std::ffi::OsStr,
    registry_path: Option<std::ffi::OsString>,
) -> Option<std::ffi::OsString> {
    if os != Os::Windows {
        return None;
    }
    let registry_path = registry_path?;
    let mut folders: Vec<PathBuf> = Vec::new();
    for folder in std::env::split_paths(&registry_path).chain(std::env::split_paths(process_path)) {
        if !folders.contains(&folder) {
            folders.push(folder);
        }
    }
    let merged = std::env::join_paths(&folders).ok()?;
    (merged != process_path).then_some(merged)
}

/// Valeur de `Path` dans la sortie de `reg query <clé> /v Path` (ligne `    Path    REG_EXPAND_SZ    <valeur>`).
fn parse_reg_path_value(output: &str) -> Option<String> {
    output.lines().find_map(|line| {
        let line = line.trim_start();
        let (name, rest) = line.split_once(char::is_whitespace)?;
        if !name.eq_ignore_ascii_case("Path") {
            return None;
        }
        let rest = rest.trim_start();
        let (kind, value) = rest.split_once(char::is_whitespace)?;
        if kind != "REG_SZ" && kind != "REG_EXPAND_SZ" {
            return None;
        }
        let value = value.trim();
        (!value.is_empty()).then(|| value.to_string())
    })
}

/// Développe les `%NOM%` d'une valeur du registre ; un nom inconnu reste tel quel.
fn expand_percent_vars(value: &str, env: Env) -> String {
    let mut out = String::new();
    let mut rest = value;
    while let Some(start) = rest.find('%') {
        out.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) if end > 0 => {
                let name = &after[..end];
                match env(name) {
                    Some(found) => out.push_str(&found.to_string_lossy()),
                    None => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            _ => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// `PATH` effectif : `Path` machine puis utilisateur, `%…%` développés. `read_key` rend la sortie de
/// `reg query <clé> /v Path` (injectée pour les tests) ; `None` si aucune des deux clés ne donne de `Path`.
fn registry_path_in(
    read_key: &dyn Fn(&str) -> Option<String>,
    env: Env,
) -> Option<std::ffi::OsString> {
    let folders: Vec<PathBuf> = [WINDOWS_MACHINE_ENV_KEY, WINDOWS_USER_ENV_KEY]
        .iter()
        .filter_map(|key| read_key(key))
        .filter_map(|output| parse_reg_path_value(&output))
        .flat_map(|value| {
            expand_percent_vars(&value, env)
                .split(';')
                .filter(|folder| !folder.is_empty())
                .map(PathBuf::from)
                .collect::<Vec<_>>()
        })
        .collect();
    if folders.is_empty() {
        return None;
    }
    std::env::join_paths(&folders).ok()
}

/// `reg query <clé> /v Path` (sous-processus) ; `None` si la commande échoue.
fn read_registry_path_key(key: &str) -> Option<String> {
    let mut command = crate::process::command("reg");
    command
        .args(["query", key, "/v", "Path"])
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null());
    let output = command.output().ok()?;
    output
        .status
        .success()
        .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
}

const GIT_DOWNLOAD_WINDOWS: &str = "https://git-scm.com/download/win";
const GIT_DOWNLOAD_LINUX: &str = "https://git-scm.com/download/linux";

/// Page d'installation de Git du système (`None` sous macOS : l'installation passe par Apple).
pub fn git_install_address(os: Os) -> Option<&'static str> {
    match os {
        Os::Macos => None,
        Os::Windows => Some(GIT_DOWNLOAD_WINDOWS),
        Os::Linux => Some(GIT_DOWNLOAD_LINUX),
    }
}

/// L'ouverture de la page de Git a été refusée : message brut du système et adresse de la page.
#[derive(Debug, Clone, PartialEq)]
pub struct GitPageRefused {
    pub output: String,
    pub address: String,
}

/// Ouvre la page de Git de `os` par `open` (lanceur injecté pour les tests) : rien d'autre n'est lancé. Appelé à
/// chaque clic.
pub fn open_git_install_page_in(
    os: Os,
    open: &dyn Fn(&str) -> Result<(), String>,
) -> Result<(), GitPageRefused> {
    let Some(address) = git_install_address(os) else {
        return Err(GitPageRefused {
            output: "This system installs Git through the Command Line Tools.".to_string(),
            address: String::new(),
        });
    };
    open(address).map_err(|output| GitPageRefused {
        output,
        address: address.to_string(),
    })
}

/// Ouvre la page de Git du système dans le navigateur par défaut (plugin `opener`).
pub fn open_git_install_page<R: Runtime>(app: &AppHandle<R>) -> Result<(), GitPageRefused> {
    open_git_install_page_in(Os::current(), &|address| {
        app.opener()
            .open_url(address, None::<&str>)
            .map_err(|e| e.to_string())
    })
}

const RELEASE_PAGE_PREFIX: &str = "https://github.com/jeanalexandre/octogit/releases/";

/// Ouvre la page d'une release d'Octogit par `open` (lanceur injecté pour les tests). Refuse toute autre adresse
/// (`https://github.com/jeanalexandre/octogit/releases/…` seulement) sans rien lancer.
pub fn open_release_page_in(
    address: &str,
    open: &dyn Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    let path = address.strip_prefix(RELEASE_PAGE_PREFIX).unwrap_or("");
    // Seulement des caractères sûrs (pas de `%`, `\`, `?`, `#`, `@`) et aucun segment vide, `.` ou `..`.
    let plain = !path.is_empty()
        && path
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-._+/".contains(c))
        && !path
            .split('/')
            .any(|part| part.is_empty() || part == ".." || part == ".");
    if !plain {
        return Err("Only a release page of Octogit can be opened.".to_string());
    }
    open(address)
}

/// Ouvre un lien du changelog par `open` (lanceur injecté pour les tests). `https://` seulement, avec un hôte, sans
/// caractère de contrôle ni espace ; tout autre schéma (`javascript:`, `file:`, `data:`, `http:`…) est refusé sans
/// rien lancer.
pub fn open_changelog_link_in(
    address: &str,
    open: &dyn Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    let rest = address.strip_prefix("https://").unwrap_or("");
    let valid = !rest.is_empty()
        && !rest.starts_with('/')
        && !address.chars().any(|c| c.is_control() || c.is_whitespace());
    if !valid {
        return Err("Only an https:// link can be opened.".to_string());
    }
    open(address)
}

/// Ouvre un lien du changelog dans le navigateur par défaut (plugin `opener`), jamais dans la webview.
pub fn open_changelog_link<R: Runtime>(app: &AppHandle<R>, address: &str) -> Result<(), String> {
    open_changelog_link_in(address, &|address| {
        app.opener()
            .open_url(address, None::<&str>)
            .map_err(|e| e.to_string())
    })
}

/// Ouvre la page d'une release d'Octogit dans le navigateur par défaut (plugin `opener`).
pub fn open_release_page<R: Runtime>(app: &AppHandle<R>, address: &str) -> Result<(), String> {
    open_release_page_in(address, &|address| {
        app.opener()
            .open_url(address, None::<&str>)
            .map_err(|e| e.to_string())
    })
}

/// Page de nouvelle issue d'Octogit, sur le formulaire « Signaler un bug » (`.github/ISSUE_TEMPLATE/`).
const BUG_REPORT_PAGE: &str = "https://github.com/jeanalexandre/octogit/issues/new?";
/// Paramètres de l'adresse d'un signalement, chacun une seule fois : rien d'autre n'est transmis à GitHub.
const BUG_REPORT_PARAMS: [&str; 7] = [
    "template", "title", "steps", "actual", "expected", "version", "system",
];
const BUG_REPORT_FORM: &str = "signaler-un-bug.yml";
/// Longueur maximale de l'adresse encodée d'un signalement.
const BUG_REPORT_MAX_LENGTH: usize = 8000;

/// Vérifie l'adresse d'un signalement de bug (J-22) : la page de nouvelle issue de `jeanalexandre/octogit`, le
/// formulaire « Signaler un bug », exactement les paramètres `template`, `title`, `steps`, `actual`, `expected`,
/// `version` et `system`, valeurs encodées (aucun espace, caractère de contrôle ni `#`), 8 000 caractères au plus.
pub fn check_bug_report_address(address: &str) -> Result<(), String> {
    if address.len() > BUG_REPORT_MAX_LENGTH {
        return Err("The report is too long.".to_string());
    }
    let refused = || Err("Only a bug report of Octogit can be opened.".to_string());
    let Some(query) = address.strip_prefix(BUG_REPORT_PAGE) else {
        return refused();
    };
    if query
        .chars()
        .any(|c| c.is_control() || c.is_whitespace() || c == '#')
    {
        return refused();
    }
    let mut seen: Vec<&str> = Vec::new();
    for pair in query.split('&') {
        let Some((name, value)) = pair.split_once('=') else {
            return refused();
        };
        if !BUG_REPORT_PARAMS.contains(&name) || seen.contains(&name) {
            return refused();
        }
        if name == "template" && value != BUG_REPORT_FORM {
            return refused();
        }
        seen.push(name);
    }
    if seen.len() != BUG_REPORT_PARAMS.len() {
        return refused();
    }
    Ok(())
}

/// Ouvre l'adresse d'un signalement de bug par `open` (lanceur injecté pour les tests), après
/// `check_bug_report_address` ; une adresse refusée ne lance rien. Erreur : le message brut du système.
pub fn open_bug_report_in(
    address: &str,
    open: &dyn Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    check_bug_report_address(address)?;
    open(address)
}

/// Ouvre la page de nouvelle issue pré-remplie dans le navigateur par défaut (plugin `opener`).
pub fn open_bug_report<R: Runtime>(app: &AppHandle<R>, address: &str) -> Result<(), String> {
    open_bug_report_in(address, &|address| {
        app.opener()
            .open_url(address, None::<&str>)
            .map_err(|e| e.to_string())
    })
}

/// Source lue pour décrire le système (`system_description_for`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SystemSource {
    /// Sortie de `sw_vers -productVersion` (« 15.2 »).
    MacosProductVersion,
    /// Sortie de `reg query "HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion"`.
    WindowsCurrentVersion,
    /// Contenu de `/etc/os-release`.
    LinuxOsRelease,
}

const WINDOWS_CURRENT_VERSION_KEY: &str = r"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion";

/// Valeur `REG_SZ` nommée `name` dans la sortie de `reg query <clé>`.
fn parse_reg_sz(output: &str, name: &str) -> Option<String> {
    output.lines().find_map(|line| {
        let mut parts = line.split_whitespace();
        if parts.next()? != name || parts.next()? != "REG_SZ" {
            return None;
        }
        let value = parts.collect::<Vec<_>>().join(" ");
        (!value.is_empty()).then_some(value)
    })
}

/// Valeur de `key` dans `/etc/os-release` (`KEY=valeur` ou `KEY="valeur"`).
fn os_release_value(text: &str, key: &str) -> Option<String> {
    text.lines().find_map(|line| {
        let (name, value) = line.split_once('=')?;
        if name.trim() != key {
            return None;
        }
        let value = value.trim().trim_matches(|c| c == '"' || c == '\'').trim();
        (!value.is_empty()).then(|| value.to_string())
    })
}

/// Système et sa version (« macOS 15.2 », « Windows 11 23H2 (build 22631) », « Ubuntu 22.04.4 LTS »), à partir des
/// sources lues par `read` (injecté pour les tests) ; le nom seul du système si sa version est illisible.
pub fn system_description_for(os: Os, read: &dyn Fn(SystemSource) -> Option<String>) -> String {
    match os {
        Os::Macos => match read(SystemSource::MacosProductVersion)
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty())
        {
            Some(version) => format!("macOS {version}"),
            None => "macOS".to_string(),
        },
        Os::Windows => {
            let output = read(SystemSource::WindowsCurrentVersion).unwrap_or_default();
            let Some(build) = parse_reg_sz(&output, "CurrentBuild") else {
                return "Windows".to_string();
            };
            // `ProductName` dit encore « Windows 10 » sous Windows 11 : le build 22000 marque Windows 11.
            let major = if build.parse::<u32>().is_ok_and(|b| b >= 22000) {
                "11"
            } else {
                "10"
            };
            match parse_reg_sz(&output, "DisplayVersion") {
                Some(display) => format!("Windows {major} {display} (build {build})"),
                None => format!("Windows {major} (build {build})"),
            }
        }
        Os::Linux => {
            let text = read(SystemSource::LinuxOsRelease).unwrap_or_default();
            if let Some(pretty) = os_release_value(&text, "PRETTY_NAME") {
                return pretty;
            }
            match (
                os_release_value(&text, "NAME"),
                os_release_value(&text, "VERSION_ID"),
            ) {
                (Some(name), Some(version)) => format!("{name} {version}"),
                (Some(name), None) => name,
                _ => "Linux".to_string(),
            }
        }
    }
}

/// Lit une source de `system_description_for` sur ce poste (sous-processus ou fichier) ; `None` en cas d'échec.
fn read_system_source(source: SystemSource) -> Option<String> {
    let run = |program: &str, args: &[&str]| {
        let output = crate::process::command(program)
            .args(args)
            .stdin(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .output()
            .ok()?;
        output
            .status
            .success()
            .then(|| String::from_utf8_lossy(&output.stdout).into_owned())
    };
    match source {
        SystemSource::MacosProductVersion => run("sw_vers", &["-productVersion"]),
        SystemSource::WindowsCurrentVersion => run("reg", &["query", WINDOWS_CURRENT_VERSION_KEY]),
        SystemSource::LinuxOsRelease => std::fs::read_to_string("/etc/os-release")
            .or_else(|_| std::fs::read_to_string("/usr/lib/os-release"))
            .ok(),
    }
}

/// Système de ce poste et sa version, affichés dans `ReportBugDialog`.
pub fn system_description() -> String {
    system_description_for(Os::current(), &read_system_source)
}

fn git_available_in(os: Os, path_var: &std::ffi::OsStr, shim_dir: &Path) -> bool {
    let Some(git) = find_in_path("git", path_var) else {
        return false;
    };
    if os == Os::Macos && git.parent() == Some(shim_dir) {
        let tools_installed = find_in_path("xcode-select", path_var).is_some_and(|tool| {
            crate::process::command(tool)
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
    crate::process::command(git)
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
    let output = crate::process::command(tool)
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

/// Sélecteur natif d'un fichier JSON à lire ; `None` si l'utilisateur annule.
/// Même contrainte que `pick_folder` : hors du fil principal.
pub fn pick_json_file<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.dialog()
        .file()
        .add_filter("JSON", &["json"])
        .blocking_pick_file()
        .and_then(|path| path.into_path().ok())
}

/// Sélecteur natif de l'endroit où écrire un fichier JSON, `name` proposé ; `None` si l'utilisateur annule. Le système
/// demande lui-même s'il faut remplacer un fichier existant. Même contrainte que `pick_folder` : hors du fil principal.
pub fn pick_json_destination<R: Runtime>(app: &AppHandle<R>, name: &str) -> Option<PathBuf> {
    app.dialog()
        .file()
        .add_filter("JSON", &["json"])
        .set_file_name(name)
        .blocking_save_file()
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

/// Identifiant de l'entrée « About Octogit » du menu de l'application.
pub const ABOUT_MENU_ID: &str = "about-octogit";

/// Vrai pour l'identifiant de l'entrée « About Octogit », faux pour tout autre.
pub fn is_about_menu_id(id: &str) -> bool {
    id == ABOUT_MENU_ID
}

/// Identifiant de l'entrée « Report a Bug… » du menu de l'application.
pub const BUG_REPORT_MENU_ID: &str = "report-bug";

/// Vrai pour l'identifiant de l'entrée « Report a Bug… », faux pour tout autre.
pub fn is_bug_report_menu_id(id: &str) -> bool {
    id == BUG_REPORT_MENU_ID
}

/// Pose le menu de l'application. macOS : menu Octogit (avec « About Octogit » et « Report a Bug… ») et menu Edit
/// prédéfini (sans lui, Cmd+C, Cmd+V et Cmd+A cessent dans les champs). Windows et Linux : menu « Help » avec
/// « Report a Bug… » et « About Octogit ».
/// Le choix d'une entrée se lit par `is_about_menu_id` et `is_bug_report_menu_id` dans `on_menu_event`. Non couvert par les tests
/// automatiques (menu natif : test manuel).
pub fn install_app_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
    let about = MenuItem::with_id(app, ABOUT_MENU_ID, "About Octogit", true, None::<&str>)?;
    let report_bug =
        MenuItem::with_id(app, BUG_REPORT_MENU_ID, "Report a Bug…", true, None::<&str>)?;
    let menu = match Os::current() {
        Os::Macos => {
            let separator = PredefinedMenuItem::separator(app)?;
            let hide = PredefinedMenuItem::hide(app, None)?;
            let hide_others = PredefinedMenuItem::hide_others(app, None)?;
            let show_all = PredefinedMenuItem::show_all(app, None)?;
            let quit = PredefinedMenuItem::quit(app, None)?;
            let octogit = Submenu::with_items(
                app,
                "Octogit",
                true,
                &[
                    &about,
                    &report_bug,
                    &separator,
                    &hide,
                    &hide_others,
                    &show_all,
                    &PredefinedMenuItem::separator(app)?,
                    &quit,
                ],
            )?;
            let edit = Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &PredefinedMenuItem::undo(app, None)?,
                    &PredefinedMenuItem::redo(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::cut(app, None)?,
                    &PredefinedMenuItem::copy(app, None)?,
                    &PredefinedMenuItem::paste(app, None)?,
                    &PredefinedMenuItem::select_all(app, None)?,
                ],
            )?;
            Menu::with_items(app, &[&octogit, &edit])?
        }
        Os::Windows | Os::Linux => {
            let help = Submenu::with_items(app, "Help", true, &[&report_bug, &about])?;
            Menu::with_items(app, &[&help])?
        }
    };
    app.set_menu(menu)?;
    Ok(())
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
/// le crate `keyring`, qui choisit le trousseau à la compilation. Le vrai trousseau n'est pas couvert par les
/// tests automatiques (test manuel sur chaque système).
pub struct KeychainStore;

const KEYCHAIN_SERVICE: &str = "Octogit SSH passphrase";

/// Entrée de la clé `key_path`, sans cible ni attribut ajouté : une autre recherche ne trouverait plus les
/// passphrases déjà enregistrées. `keyring` se connecte au trousseau une seule fois par processus et garde l'échec :
/// `Entry::new` ne dit alors que « No default store », la cause est dans `store_status`.
fn keychain_entry(key_path: &str) -> Result<keyring::Entry, String> {
    let unavailable = |e: &keyring::Error| format!("The keychain is unavailable: {e}");
    keyring::Entry::store_status()
        .as_ref()
        .map_err(unavailable)?;
    keyring::Entry::new(KEYCHAIN_SERVICE, key_path).map_err(|e| unavailable(&e))
}

/// Une passphrase absente du trousseau n'est pas une erreur.
fn read_passphrase(read: keyring::Result<String>) -> Result<Option<String>, String> {
    match read {
        Ok(passphrase) => Ok(Some(passphrase)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("The keychain could not be read: {e}")),
    }
}

impl PassphraseStore for KeychainStore {
    fn kind(&self) -> &'static str {
        keychain_kind(Os::current())
    }

    fn get(&self, key_path: &str) -> Result<Option<String>, String> {
        read_passphrase(keychain_entry(key_path)?.get_password())
    }

    fn set(&self, key_path: &str, passphrase: &str) -> Result<(), String> {
        keychain_entry(key_path)?
            .set_password(passphrase)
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

    #[test]
    fn only_the_about_entry_id_is_recognised() {
        assert!(is_about_menu_id(ABOUT_MENU_ID));
        assert!(is_about_menu_id("about-octogit"));
        for other in ["", "about", "About Octogit", "quit", "about-octogit "] {
            assert!(!is_about_menu_id(other), "{other:?}");
        }
    }

    #[test]
    fn signaler_un_bug_ca_1_only_the_report_bug_entry_id_is_recognised() {
        assert!(is_bug_report_menu_id(BUG_REPORT_MENU_ID));
        assert!(is_bug_report_menu_id("report-bug"));
        assert!(!is_about_menu_id(BUG_REPORT_MENU_ID));
        assert!(!is_bug_report_menu_id(ABOUT_MENU_ID));
        for other in ["", "report", "Report a Bug…", "report-bug "] {
            assert!(!is_bug_report_menu_id(other), "{other:?}");
        }
    }

    const BUG_ADDRESS: &str = "https://github.com/jeanalexandre/octogit/issues/new?template=signaler-un-bug.yml&title=Crash%20%26%20%2312&steps=%C3%89tape%201%0A100%25&actual=x&expected=y&version=1.2.0&system=macOS%2015.2";

    #[test]
    fn signaler_un_bug_ca_5_the_prefilled_address_is_handed_to_the_opener_unchanged() {
        let opened = std::cell::RefCell::new(Vec::new());
        let open = |address: &str| {
            opened.borrow_mut().push(address.to_string());
            Ok(())
        };
        assert_eq!(open_bug_report_in(BUG_ADDRESS, &open), Ok(()));
        assert_eq!(opened.borrow().as_slice(), [BUG_ADDRESS.to_string()]);
    }

    #[test]
    fn signaler_un_bug_ca_8_a_refused_opening_returns_the_raw_message() {
        let refuse = |_: &str| Err("No default browser (os error 2)".to_string());
        assert_eq!(
            open_bug_report_in(BUG_ADDRESS, &refuse),
            Err("No default browser (os error 2)".to_string())
        );
    }

    #[test]
    fn signaler_un_bug_ca_6_any_other_address_is_refused_without_opening_anything() {
        let open = |address: &str| -> Result<(), String> { panic!("opened {address}") };
        let base = "https://github.com/jeanalexandre/octogit/issues/new?";
        let fields =
            "template=signaler-un-bug.yml&title=a&steps=b&actual=c&expected=d&version=1&system=s";
        let refused = [
            String::new(),
            "https://github.com/jeanalexandre/octogit/issues/new".to_string(),
            format!("https://github.com/other/octogit/issues/new?{fields}"),
            format!("https://github.com/jeanalexandre/octogit/issues/new/?{fields}"),
            format!("http://github.com/jeanalexandre/octogit/issues/new?{fields}"),
            format!("https://github.com.evil.test/jeanalexandre/octogit/issues/new?{fields}"),
            // Un paramètre de plus : chemin, profil, adresse e-mail, labels…
            format!("{base}{fields}&path=%2FUsers%2Falice"),
            format!("{base}{fields}&labels=bug"),
            format!("{base}{fields}&email=alice%40example.com"),
            // Un paramètre en double, un paramètre manquant, un autre formulaire.
            format!("{base}{fields}&title=b"),
            format!(
                "{base}template=signaler-un-bug.yml&title=a&steps=b&actual=c&expected=d&version=1"
            ),
            format!(
                "{base}template=other.yml&title=a&steps=b&actual=c&expected=d&version=1&system=s"
            ),
            // Un fragment, un caractère non encodé.
            format!("{base}{fields}#x"),
            format!("{base}{fields} x"),
            format!("{base}{fields}\nx"),
            format!("{base}{fields}&"),
        ];
        for address in &refused {
            assert!(open_bug_report_in(address, &open).is_err(), "{address:?}");
        }
    }

    #[test]
    fn signaler_un_bug_ca_7_an_address_over_8000_characters_is_refused_not_truncated() {
        let opened = std::cell::RefCell::new(Vec::new());
        let open = |address: &str| {
            opened.borrow_mut().push(address.to_string());
            Ok(())
        };
        let head = "https://github.com/jeanalexandre/octogit/issues/new?template=signaler-un-bug.yml&title=a&steps=b&expected=d&version=1&system=s&actual=";
        let fits = format!("{head}{}", "x".repeat(8000 - head.len()));
        assert_eq!(fits.len(), 8000);
        assert_eq!(open_bug_report_in(&fits, &open), Ok(()));
        let over = format!("{fits}x");
        assert_eq!(
            open_bug_report_in(&over, &open),
            Err("The report is too long.".to_string())
        );
        assert_eq!(opened.borrow().as_slice(), [fits]);
    }

    #[test]
    fn signaler_un_bug_ca_2_the_system_and_its_version_on_macos() {
        let read = |what: SystemSource| match what {
            SystemSource::MacosProductVersion => Some("15.2\n".to_string()),
            _ => None,
        };
        assert_eq!(system_description_for(Os::Macos, &read), "macOS 15.2");
        assert_eq!(system_description_for(Os::Macos, &|_| None), "macOS");
    }

    #[test]
    fn signaler_un_bug_ca_2_the_system_and_its_version_on_windows() {
        let reg = |build: &str, display: Option<&str>| {
            let mut out = String::from(
                "\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\r\n    ProductName    REG_SZ    Windows 10 Pro\r\n",
            );
            out.push_str(&format!("    CurrentBuild    REG_SZ    {build}\r\n"));
            if let Some(display) = display {
                out.push_str(&format!("    DisplayVersion    REG_SZ    {display}\r\n"));
            }
            out
        };
        let with = |output: String| {
            move |what: SystemSource| match what {
                SystemSource::WindowsCurrentVersion => Some(output.clone()),
                _ => None,
            }
        };
        // `ProductName` dit encore « Windows 10 » sous Windows 11 : le numéro de build tranche (22000 et plus).
        assert_eq!(
            system_description_for(Os::Windows, &with(reg("22631", Some("23H2")))),
            "Windows 11 23H2 (build 22631)"
        );
        assert_eq!(
            system_description_for(Os::Windows, &with(reg("19045", Some("22H2")))),
            "Windows 10 22H2 (build 19045)"
        );
        assert_eq!(
            system_description_for(Os::Windows, &with(reg("19045", None))),
            "Windows 10 (build 19045)"
        );
        assert_eq!(system_description_for(Os::Windows, &|_| None), "Windows");
    }

    #[test]
    fn signaler_un_bug_ca_2_the_system_and_its_version_on_linux() {
        let with = |text: &'static str| {
            move |what: SystemSource| match what {
                SystemSource::LinuxOsRelease => Some(text.to_string()),
                _ => None,
            }
        };
        assert_eq!(
            system_description_for(
                Os::Linux,
                &with(
                    "NAME=\"Ubuntu\"\nVERSION_ID=\"22.04\"\nPRETTY_NAME=\"Ubuntu 22.04.4 LTS\"\n"
                )
            ),
            "Ubuntu 22.04.4 LTS"
        );
        assert_eq!(
            system_description_for(Os::Linux, &with("NAME=Fedora\nVERSION_ID=41\n")),
            "Fedora 41"
        );
        assert_eq!(
            system_description_for(Os::Linux, &with("# vide\n")),
            "Linux"
        );
        assert_eq!(system_description_for(Os::Linux, &|_| None), "Linux");
    }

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
        let _one = one_at_a_time();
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
    fn distribuer_et_mettre_a_jour_ca_9_the_keychain_service_name_is_the_one_older_versions_use() {
        // Service `Octogit SSH passphrase`, compte = chemin de la clé privée : une version plus ancienne
        // relit la passphrase enregistrée seulement si ce nom ne change jamais.
        assert_eq!(KEYCHAIN_SERVICE, "Octogit SSH passphrase");
    }

    /// Construire l'entrée ne lit pas le trousseau sous macOS et Windows ; sous Linux, il faudrait s'y connecter.
    /// Sous Windows, une cible ajoutée donnerait `None`.
    #[cfg(any(target_os = "macos", target_os = "windows"))]
    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_a_keychain_entry_is_the_service_and_the_key_path_only() {
        let entry = keychain_entry("/keys/id").unwrap();
        assert_eq!(
            entry.inner.get_specifiers(),
            Some(("Octogit SSH passphrase".to_string(), "/keys/id".to_string()))
        );
    }

    #[test]
    fn configurer_les_profils_ca_15_a_passphrase_missing_from_the_keychain_is_not_an_error() {
        assert_eq!(
            read_passphrase(Ok("s3cret".to_string())),
            Ok(Some("s3cret".to_string()))
        );
        assert_eq!(read_passphrase(Err(keyring::Error::NoEntry)), Ok(None));
        let locked = keyring::Error::NoStorageAccess("the prompt was dismissed".into());
        let error = read_passphrase(Err(locked)).unwrap_err();
        assert!(
            error.starts_with("The keychain could not be read: ")
                && error.contains("the prompt was dismissed"),
            "{error}"
        );
    }

    /// Le bus de session est remplacé par une adresse où rien n'écoute : le vrai trousseau n'est jamais joint.
    /// `keyring` garde l'état du trousseau pour tout le processus : le test se relance dans le sien.
    #[cfg(target_os = "linux")]
    #[test]
    fn an_unavailable_keychain_is_reported_with_its_real_cause() {
        const BUS: &str = "DBUS_SESSION_BUS_ADDRESS";
        const NO_BUS: &str = "unix:path=/nonexistent/octogit-test-bus";
        if process_env(BUS).is_some_and(|address| address == NO_BUS) {
            // Le second appel lit l'échec gardé en mémoire : même message.
            for _ in 0..2 {
                for error in [
                    KeychainStore.get("/keys/id").unwrap_err(),
                    KeychainStore.set("/keys/id", "s3cret").unwrap_err(),
                ] {
                    assert!(
                        error.starts_with("The keychain is unavailable: ")
                            && error.contains("No such file or directory"),
                        "{error}"
                    );
                }
            }
            return;
        }
        let output = std::process::Command::new(std::env::current_exe().unwrap())
            .args([
                "--exact",
                "tests::an_unavailable_keychain_is_reported_with_its_real_cause",
            ])
            .env(BUS, NO_BUS)
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&output.stdout);
        assert!(
            output.status.success() && text.contains("1 passed"),
            "{text}"
        );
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

    /// Sous Linux, un exécutable écrit par un test pendant qu'un autre lance un processus reste ouvert dans
    /// l'enfant jusqu'à son `exec`, et le lancer échoue alors (`ETXTBSY`). Les tests qui écrivent de faux
    /// binaires et les lancent passent donc un à un.
    #[cfg(unix)]
    fn one_at_a_time() -> std::sync::MutexGuard<'static, ()> {
        static LOCK: Mutex<()> = Mutex::new(());
        LOCK.lock().unwrap_or_else(|e| e.into_inner())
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
        let _one = one_at_a_time();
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
        let _one = one_at_a_time();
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
        let _one = one_at_a_time();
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
        let _one = one_at_a_time();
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
        let _one = one_at_a_time();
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
        let _one = one_at_a_time();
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

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_27_without_git_nothing_is_available_on_windows_and_linux_and_no_xcode_select_runs(
    ) {
        let bin = fake_bin("s110-nogit", &[("xcode-select", "exit 0")]);
        assert!(!git_available_in(Os::Windows, bin.as_os_str(), &bin));
        assert!(!git_available_in(Os::Linux, bin.as_os_str(), &bin));
        assert!(
            calls(&bin).is_empty(),
            "no xcode-select outside macOS: {:?}",
            calls(&bin)
        );
        let _ = std::fs::remove_dir_all(&bin);
    }

    #[test]
    fn demarrer_un_depot_ca_27_macos_has_no_git_page_and_the_others_have_their_own() {
        assert_eq!(git_install_address(Os::Macos), None);
        assert_eq!(
            git_install_address(Os::Windows),
            Some("https://git-scm.com/download/win")
        );
        assert_eq!(
            git_install_address(Os::Linux),
            Some("https://git-scm.com/download/linux")
        );
    }

    #[test]
    fn demarrer_un_depot_ca_28_each_call_opens_the_page_of_the_system_and_nothing_else() {
        for (os, address) in [
            (Os::Windows, "https://git-scm.com/download/win"),
            (Os::Linux, "https://git-scm.com/download/linux"),
        ] {
            let opened = std::cell::RefCell::new(Vec::<String>::new());
            let open = |url: &str| {
                opened.borrow_mut().push(url.to_string());
                Ok(())
            };
            assert_eq!(open_git_install_page_in(os, &open), Ok(()));
            assert_eq!(open_git_install_page_in(os, &open), Ok(()));
            assert_eq!(*opened.borrow(), [address, address]);
        }
    }

    #[test]
    fn demarrer_un_depot_ca_28_macos_opens_no_page() {
        let opened = std::cell::Cell::new(false);
        let open = |_: &str| {
            opened.set(true);
            Ok(())
        };
        assert!(open_git_install_page_in(Os::Macos, &open).is_err());
        assert!(!opened.get());
    }

    #[test]
    fn distribuer_ca_11_only_a_release_page_of_octogit_is_opened() {
        let opened = std::cell::RefCell::new(Vec::<String>::new());
        let open = |url: &str| {
            opened.borrow_mut().push(url.to_string());
            Ok(())
        };
        let good = "https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0";
        assert_eq!(open_release_page_in(good, &open), Ok(()));
        for refused in [
            "https://example.com/",
            "http://github.com/jeanalexandre/octogit/releases/tag/v1.3.0",
            "https://github.com/jeanalexandre/octogit/releases",
            "https://github.com/jeanalexandre/octogit/releases/../../other/repo",
            "https://github.com/jeanalexandre/octogit/releases/%2e%2e/%2e%2e/evil/repo",
            "https://github.com/jeanalexandre/octogit/releases/%2E%2E/%2E%2E/evil/repo",
            "https://github.com/jeanalexandre/octogit/releases/..\\..\\..\\evil\\repo",
            "https://github.com/jeanalexandre/octogit/releases/tag/v1?x=1",
            "https://github.com/jeanalexandre/octogit/releases/tag/v1#x",
            "https://github.com/jeanalexandre/octogit/releases/tag//v1",
            "https://github.com/jeanalexandre/octogit/releases/@evil",
            "https://github.com/jeanalexandre/octogit-evil/releases/tag/v1",
            "file:///etc/passwd",
            "",
        ] {
            assert!(open_release_page_in(refused, &open).is_err(), "{refused}");
        }
        assert_eq!(*opened.borrow(), [good]);
    }

    #[test]
    fn distribuer_ca_4_only_an_https_link_of_the_changelog_is_opened() {
        let opened = std::cell::RefCell::new(Vec::<String>::new());
        let open = |url: &str| {
            opened.borrow_mut().push(url.to_string());
            Ok(())
        };
        let good = [
            "https://example.com/docs?a=1#top",
            "https://github.com/jeanalexandre/octogit/pull/12",
        ];
        for address in good {
            assert_eq!(open_changelog_link_in(address, &open), Ok(()), "{address}");
        }
        for refused in [
            "javascript:alert(1)",
            "JavaScript:alert(1)",
            " https://example.com/",
            "file:///etc/passwd",
            "data:text/html,<script>alert(1)</script>",
            "http://example.com/",
            "mailto:a@example.com",
            "ftp://example.com/",
            "https:",
            "https://",
            "",
            "https://example.com/\u{0}",
            "https://example.com/\nx",
            "https://example.com/\u{7f}",
            "https://exa mple.com/",
            "//example.com/",
        ] {
            assert!(
                open_changelog_link_in(refused, &open).is_err(),
                "{refused:?}"
            );
        }
        assert_eq!(*opened.borrow(), good);
    }

    #[test]
    fn distribuer_ca_4_a_refused_opening_of_a_changelog_link_reports_the_raw_message() {
        let refuse = |_: &str| Err("No default browser found".to_string());
        assert_eq!(
            open_changelog_link_in("https://example.com/", &refuse),
            Err("No default browser found".to_string())
        );
    }

    #[test]
    fn distribuer_ca_11_a_refused_opening_of_the_release_page_reports_the_raw_message() {
        let refuse = |_: &str| Err("No default browser found".to_string());
        assert_eq!(
            open_release_page_in(
                "https://github.com/jeanalexandre/octogit/releases/tag/v1.3.0",
                &refuse
            ),
            Err("No default browser found".to_string())
        );
    }

    #[test]
    fn demarrer_un_depot_ca_30_a_refused_opening_reports_the_raw_message_and_the_address() {
        let refuse = |_: &str| Err("No default browser found".to_string());
        assert_eq!(
            open_git_install_page_in(Os::Windows, &refuse),
            Err(GitPageRefused {
                output: "No default browser found".to_string(),
                address: "https://git-scm.com/download/win".to_string()
            })
        );
        assert_eq!(
            open_git_install_page_in(Os::Linux, &refuse),
            Err(GitPageRefused {
                output: "No default browser found".to_string(),
                address: "https://git-scm.com/download/linux".to_string()
            })
        );
    }

    #[test]
    fn demarrer_un_depot_ca_29_the_registry_path_is_machine_then_user_with_variables_expanded() {
        let read = |key: &str| {
            Some(if key.starts_with("HKLM") {
                "\r\nHKEY_LOCAL_MACHINE\\SYSTEM\r\n    Path    REG_EXPAND_SZ    %ROOT%/system32;/opt/machine bin\r\n\r\n"
                    .to_string()
            } else {
                "HKEY_CURRENT_USER\\Environment\r\n    Path    REG_SZ    /opt/user/bin;%UNKNOWN%\r\n"
                    .to_string()
            })
        };
        let env = |name: &str| (name == "ROOT").then(|| std::ffi::OsString::from("/win"));
        let path = registry_path_in(&read, &env).unwrap();
        let folders: Vec<PathBuf> = std::env::split_paths(&path).collect();
        assert_eq!(
            folders,
            [
                PathBuf::from("/win/system32"),
                PathBuf::from("/opt/machine bin"),
                PathBuf::from("/opt/user/bin"),
                PathBuf::from("%UNKNOWN%"),
            ]
        );
    }

    #[test]
    fn demarrer_un_depot_ca_29_an_unreadable_registry_gives_no_path() {
        let env = |_: &str| None;
        assert_eq!(registry_path_in(&|_| None, &env), None);
        assert_eq!(
            registry_path_in(&|_| Some("ERROR: not found\r\n".to_string()), &env),
            None
        );
    }

    #[test]
    fn demarrer_un_depot_ca_29_windows_searches_the_registry_path_the_others_the_process_path() {
        let process = std::ffi::OsString::from("/process");
        let registry = || Some(std::ffi::OsString::from("/registry"));
        assert_eq!(
            git_search_path_for(Os::Windows, process.clone(), &registry),
            std::ffi::OsString::from("/registry")
        );
        assert_eq!(
            git_search_path_for(Os::Windows, process.clone(), &|| None),
            process
        );
        assert_eq!(
            git_search_path_for(Os::Linux, process.clone(), &registry),
            process
        );
        assert_eq!(
            git_search_path_for(Os::Macos, process.clone(), &registry),
            process
        );
    }

    #[test]
    fn demarrer_un_depot_ca_29_windows_relays_the_registry_path_to_every_launch_of_git() {
        let registry = std::env::join_paths(["/registry", "/shared"]).unwrap();
        let process = std::env::join_paths(["/process-only", "/shared"]).unwrap();
        let relayed = relayed_path_for(Os::Windows, &process, Some(registry.clone())).unwrap();
        let folders: Vec<PathBuf> = std::env::split_paths(&relayed).collect();
        assert_eq!(
            folders,
            [
                PathBuf::from("/registry"),
                PathBuf::from("/shared"),
                PathBuf::from("/process-only"),
            ],
            "registry folders first, then the process ones the registry lacks, no duplicate"
        );
    }

    #[test]
    fn demarrer_un_depot_ca_29_nothing_is_relayed_outside_windows_or_without_a_registry_path() {
        let process = std::ffi::OsString::from("/process");
        let registry = Some(std::ffi::OsString::from("/registry"));
        assert_eq!(
            relayed_path_for(Os::Linux, &process, registry.clone()),
            None
        );
        assert_eq!(relayed_path_for(Os::Macos, &process, registry), None);
        assert_eq!(relayed_path_for(Os::Windows, &process, None), None);
        let same = Some(process.clone());
        assert_eq!(relayed_path_for(Os::Windows, &process, same), None);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_29_a_git_that_appeared_in_the_new_path_is_found_at_each_check() {
        let _one = one_at_a_time();
        let empty = fake_bin("s110-empty", &[]);
        let installed = fake_bin("s110-installed", &[("git", "exit 0")]);
        let registry_dir = std::cell::RefCell::new(empty.clone());
        let registry = || Some(registry_dir.borrow().as_os_str().to_os_string());
        let check = || {
            let path =
                git_search_path_for(Os::Windows, empty.as_os_str().to_os_string(), &registry);
            git_available_in(Os::Windows, &path, &empty)
        };
        assert!(!check());
        *registry_dir.borrow_mut() = installed.clone();
        assert!(check(), "the process PATH has no git, the registry one has");
        let _ = std::fs::remove_dir_all(&empty);
        let _ = std::fs::remove_dir_all(&installed);
    }

    #[cfg(unix)]
    #[test]
    fn demarrer_un_depot_ca_31_with_git_installed_only_git_version_runs() {
        let _one = one_at_a_time();
        let bin = fake_bin(
            "s110-git",
            &[
                ("git", "echo 'git version 2.47.0'"),
                ("xcode-select", "exit 0"),
            ],
        );
        for os in [Os::Windows, Os::Linux] {
            assert!(git_available_in(os, bin.as_os_str(), &bin));
        }
        assert_eq!(calls(&bin), ["git --version", "git --version"]);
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
