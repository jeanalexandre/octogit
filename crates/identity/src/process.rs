//! Lancement des sous-processus du crate. Sous Windows, l'application n'a pas de console
//! (`windows_subsystem = "windows"`) : sans `CREATE_NO_WINDOW`, Windows en ouvre une par processus.
//! Tout lancement hors des tests passe par `command` (vérifié par `src-tauri/tests/no_console.rs`).

use std::ffi::OsStr;
use std::process::Command;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// `Command::new(program)`, sans console sous Windows.
pub(crate) fn command(program: impl AsRef<OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut command = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}
