//! Bandeau de mise à jour : vérification des releases publiées (crate `octogit-update`, lecture seule) au
//! lancement par la commande `check_update`, puis toutes les 24 h par une minuterie de Rust qui émet
//! l'événement `update-available`. Une erreur de vérification n'est jamais remontée : « aucune mise à jour ».

use std::time::Duration;

use serde::{Deserialize, Serialize};
use specta::Type;

/// Une release stable publiée depuis la version installée : sa version, l'adresse de sa page et son changelog
/// (Markdown du corps de la release, sans retouche ; vide si elle n'en a pas).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct ReleaseView {
    pub version: String,
    pub url: String,
    pub notes: String,
}

/// Release stable plus récente que la version installée : sa version et l'adresse de sa page, puis toutes les
/// releases stables publiées depuis l'installée (la plus récente d'abord) pour `ChangelogDialog`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateView {
    pub version: String,
    pub url: String,
    pub releases: Vec<ReleaseView>,
}

/// Événement `update-available` (typé par tauri-specta) : la vérification périodique a trouvé une release.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type, tauri_specta::Event)]
pub struct UpdateAvailable(pub UpdateView);

/// Une vérification maintenant, à l'adresse de `OCTOGIT_RELEASES_URL` (défaut : l'API publique).
pub fn check_update(installed: &str) -> Option<UpdateView> {
    octogit_update::check(installed).map(|update| UpdateView {
        version: update.version,
        url: update.url,
        releases: update
            .releases
            .into_iter()
            .map(|release| ReleaseView {
                version: release.version,
                url: release.url,
                notes: release.notes,
            })
            .collect(),
    })
}

/// Minuterie : toutes les `interval` (la vérification du lancement est celle de `check_update`), cherche une
/// release et la passe à `on_update`. Le fil vit jusqu'à la fin du processus.
pub fn spawn_timer(
    installed: String,
    interval: Duration,
    on_update: impl Fn(UpdateView) + Send + 'static,
) {
    std::thread::spawn(move || loop {
        std::thread::sleep(interval);
        if let Some(update) = check_update(&installed) {
            on_update(update);
        }
    });
}
