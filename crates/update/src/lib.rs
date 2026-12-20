//! Vérification des versions publiées d'Octogit : lecture seule de l'API publique des releases, sans
//! compte ni jeton. Rien n'est téléchargé ni installé ; toute erreur rend « rien », sans bruit.

use std::time::Duration;

use semver::Version;
use serde::Deserialize;

/// Adresse par défaut de la liste des releases (GET, sans jeton). `OCTOGIT_RELEASES_URL` la remplace en test.
pub const DEFAULT_RELEASES_URL: &str =
    "https://api.github.com/repos/jeanalexandre/octogit/releases";

/// Cadence de production : une vérification au lancement, puis toutes les 24 h.
pub const DEFAULT_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);

/// Délai maximal d'une vérification (réseau lent ou coupé : « rien », sans bruit).
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Une release stable plus récente que la version installée.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Update {
    /// Version sans le `v` du tag (`1.3.0`).
    pub version: String,
    /// Adresse de la page de la release.
    pub url: String,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    html_url: String,
}

/// La release stable la plus récente de `json` (liste de l'API) strictement supérieure à `installed`, ou rien.
/// Brouillons, pré-versions et tags qui ne sont pas `vX.Y.Z` sont écartés ; une release retirée n'est plus dans la
/// liste. Fonction pure : aucun accès réseau.
pub fn newest_update(json: &str, installed: &str) -> Option<Update> {
    let installed = Version::parse(installed).ok()?;
    let releases: Vec<Release> = serde_json::from_str(json).ok()?;
    releases
        .into_iter()
        .filter(|release| !release.draft && !release.prerelease)
        .filter_map(|release| {
            let version = Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
            version
                .pre
                .is_empty()
                .then_some((version, release.html_url))
        })
        .filter(|(version, _)| *version > installed)
        .max_by(|(a, _), (b, _)| a.cmp(b))
        .map(|(version, url)| Update {
            version: version.to_string(),
            url,
        })
}

/// Lit la liste des releases à `url` et rend la mise à jour disponible. Toute erreur (réseau, statut, JSON) rend `None`.
pub fn check_at(url: &str, installed: &str) -> Option<Update> {
    let client = reqwest::blocking::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .user_agent(concat!("octogit/", env!("CARGO_PKG_VERSION")))
        .build()
        .ok()?;
    let response = client
        .get(url)
        .header("accept", "application/vnd.github+json")
        .send()
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    newest_update(&response.text().ok()?, installed)
}

/// Comme `check_at`, à l'adresse de `OCTOGIT_RELEASES_URL` (défaut : l'API publique de `jeanalexandre/octogit`).
pub fn check(installed: &str) -> Option<Update> {
    let url = std::env::var("OCTOGIT_RELEASES_URL")
        .ok()
        .filter(|url| !url.is_empty())
        .unwrap_or_else(|| DEFAULT_RELEASES_URL.to_string());
    check_at(&url, installed)
}

/// Cadence des vérifications : 24 h, ou `OCTOGIT_UPDATE_INTERVAL_MS` (tests seulement).
pub fn interval() -> Duration {
    std::env::var("OCTOGIT_UPDATE_INTERVAL_MS")
        .ok()
        .and_then(|ms| ms.parse::<u64>().ok())
        .filter(|ms| *ms > 0)
        .map_or(DEFAULT_INTERVAL, Duration::from_millis)
}
