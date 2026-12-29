//! « Report a Bug… » : l'entrée du menu de l'application (`octogit_platform::install_app_menu`) émet cet
//! événement, sans charge utile, et l'interface ouvre `ReportBugDialog` (J-22).

use serde::{Deserialize, Serialize};
use specta::Type;

/// Événement `report-bug-requested` (typé par tauri-specta) : l'utilisateur a choisi « Report a Bug… ».
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, tauri_specta::Event)]
pub struct ReportBugRequested;
