//! Vérification des versions publiées d'Octogit : lecture seule de l'API publique des releases, sans
//! compte ni jeton. Rien n'est téléchargé ni installé. Un échec (`Err`, sa cause en une ligne) se distingue de « à
//! jour » (`Ok(None)`) : la vérification automatique le tait, celle d'`AboutDialog` le dit.

use std::time::Duration;

use semver::Version;
use serde::Deserialize;

/// Adresse par défaut de la liste des releases (GET, sans jeton). `OCTOGIT_RELEASES_URL` la remplace en test.
pub const DEFAULT_RELEASES_URL: &str =
    "https://api.github.com/repos/jeanalexandre/octogit/releases";

/// Cadence de production : une vérification au lancement, puis toutes les 24 h.
pub const DEFAULT_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);

/// Délai maximal d'une vérification, corps de la réponse compris (réseau lent ou coupé : échec).
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);

/// Une release stable plus récente que la version installée, avec son changelog.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReleaseNotes {
    /// Version sans le `v` du tag (`1.3.0`).
    pub version: String,
    /// Adresse de la page de la release.
    pub url: String,
    /// Corps de la release (Markdown de l'API), transmis sans retouche ; vide si absent ou `null`.
    pub notes: String,
}

/// La release stable la plus récente plus récente que la version installée, et toutes celles publiées depuis.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Update {
    /// Version sans le `v` du tag (`1.3.0`) de la plus récente.
    pub version: String,
    /// Adresse de la page de la plus récente.
    pub url: String,
    /// Toutes les releases stables strictement supérieures à l'installée, de la plus récente à la plus ancienne.
    pub releases: Vec<ReleaseNotes>,
}

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    html_url: String,
    #[serde(default)]
    body: Option<String>,
}

/// Les releases stables de `json` (liste de l'API) strictement supérieures à `installed`, de la plus récente à la
/// plus ancienne ; `Ok(None)` si aucune, `Err` si `json` ou `installed` est illisible. Brouillons, pré-versions et
/// tags qui ne sont pas `vX.Y.Z` sont écartés ; une release retirée n'est plus dans la liste. Fonction pure :
/// aucun accès réseau.
pub fn newest_update(json: &str, installed: &str) -> Result<Option<Update>, String> {
    let installed = Version::parse(installed).map_err(|e| e.to_string())?;
    let releases: Vec<Release> = serde_json::from_str(json).map_err(|e| e.to_string())?;
    let mut newer: Vec<(Version, ReleaseNotes)> = releases
        .into_iter()
        .filter(|release| !release.draft && !release.prerelease)
        .filter_map(|release| {
            let version = Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
            if !version.pre.is_empty() || version <= installed {
                return None;
            }
            let notes = ReleaseNotes {
                version: version.to_string(),
                url: release.html_url,
                notes: release.body.unwrap_or_default(),
            };
            Some((version, notes))
        })
        .collect();
    newer.sort_by(|(a, _), (b, _)| b.cmp(a));
    let releases: Vec<ReleaseNotes> = newer.into_iter().map(|(_, notes)| notes).collect();
    Ok(releases.first().cloned().map(|newest| Update {
        version: newest.version,
        url: newest.url,
        releases,
    }))
}

/// Lit la liste des releases à `url` et rend la mise à jour disponible, `Ok(None)` si aucune. `Err` :
/// réseau, délai, statut d'erreur ou réponse illisible.
pub fn check_at(url: &str, installed: &str) -> Result<Option<Update>, String> {
    let client = reqwest::blocking::Client::builder()
        .user_agent(concat!("octogit/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| e.to_string())?;
    let response = client
        .get(url)
        .header("accept", "application/vnd.github+json")
        // Sur la requête : réglé sur le client, le délai repartirait de zéro pour le corps.
        .timeout(REQUEST_TIMEOUT)
        .send()
        .and_then(|response| response.error_for_status())
        .map_err(|e| e.to_string())?;
    newest_update(&response.text().map_err(|e| e.to_string())?, installed)
}

/// Comme `check_at`, à l'adresse de `OCTOGIT_RELEASES_URL` (défaut : l'API publique de `jeanalexandre/octogit`).
pub fn check(installed: &str) -> Result<Option<Update>, String> {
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
