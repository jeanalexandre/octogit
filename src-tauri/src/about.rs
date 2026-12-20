//! « About Octogit » : l'entrée du menu de l'application (`octogit_platform::install_app_menu`) émet cet
//! événement, sans charge utile, et l'interface ouvre `AboutDialog`.

use serde::{Deserialize, Serialize};
use specta::Type;

/// Événement `about-requested` (typé par tauri-specta) : l'utilisateur a choisi « About Octogit ».
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, tauri_specta::Event)]
pub struct AboutRequested;
