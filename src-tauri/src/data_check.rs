//! Contrôle des données au lancement : un fichier écrit par une version plus récente (`version` inconnu) ferme
//! l'accès à l'application (`DataVersionError`). Lecture seule : rien n'est écrit.

use octogit_store::Store;
use serde::{Deserialize, Serialize};
use specta::Type;

/// Pourquoi Octogit ne s'ouvre pas : la version installée, le fichier concerné, le format que ses données
/// ont (écrit par une version plus récente) et celui que la version installée sait lire.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct DataVersionErrorView {
    pub installed_version: String,
    pub file: String,
    pub data_format: u32,
    pub known_format: u32,
}

/// `None` si les données se lisent, sinon l'erreur à afficher. N'écrit rien.
pub fn check(store: &Store, installed_version: &str) -> Option<DataVersionErrorView> {
    store
        .check_compatibility()
        .err()
        .map(|error| DataVersionErrorView {
            installed_version: installed_version.to_string(),
            file: error.file.to_string(),
            data_format: error.found,
            known_format: error.known,
        })
}
