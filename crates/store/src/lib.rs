//! Persistance locale : fichiers JSON versionnés, écriture atomique, dans le dossier de données.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use octogit_identity::Profile;
use serde::{Deserialize, Serialize};

pub const REPOSITORIES_FILE: &str = "repositories.json";
pub const REPOSITORIES_VERSION: u32 = 6;

pub const PREFERENCES_FILE: &str = "preferences.json";
pub const PREFERENCES_VERSION: u32 = 9;

pub const PROFILES_FILE: &str = "profiles.json";
pub const PROFILES_VERSION: u32 = 3;

pub const PALETTES_FILE: &str = "palettes.json";
pub const PALETTES_VERSION: u32 = 1;

/// Nombre de copies `<nom>.v<n>.bak` gardées par fichier (les `n` les plus grands).
pub const BACKUPS_KEPT: usize = 4;

/// Un fichier de données a un `version` supérieur à celui que cette version d'Octogit connaît : rien n'est lu
/// comme valide ni écrit. Dans un `io::Error` (écritures), retrouvée par `DataTooNew::from_io`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DataTooNew {
    /// Nom du fichier (`profiles.json`…).
    pub file: &'static str,
    /// `version` lue dans le fichier.
    pub found: u32,
    /// Plus grand `version` connu pour ce fichier.
    pub known: u32,
}

impl DataTooNew {
    /// L'erreur d'une écriture refusée, si c'en est une.
    pub fn from_io(error: &io::Error) -> Option<&DataTooNew> {
        error.get_ref()?.downcast_ref::<DataTooNew>()
    }
}

impl std::fmt::Display for DataTooNew {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "{} was written by a newer version (format {}, this version reads up to {}).",
            self.file, self.found, self.known
        )
    }
}

impl std::error::Error for DataTooNew {}

impl From<DataTooNew> for io::Error {
    fn from(error: DataTooNew) -> Self {
        io::Error::new(io::ErrorKind::InvalidData, error)
    }
}

/// Profils dans l'ordre de `ProfileSettings`, chacun avec ses règles de rattachement. La version 1
/// n'a pas de règles : elle est lue avec des règles vides. La version 3 ajoute `delete_worktree_branch`, vrai avant elle.
/// Un fichier plus ancien passe à la version courante à la prochaine écriture.
#[derive(Debug, Serialize, Deserialize)]
struct ProfilesFile {
    version: u32,
    #[serde(default)]
    profiles: Vec<Profile>,
}

/// Palettes personnelles, dans l'ordre de leur création.
#[derive(Debug, Serialize, Deserialize)]
struct PalettesFile {
    version: u32,
    palettes: Vec<CustomPalette>,
}

/// Palette personnelle : une couleur `#rrggbb` par nom de token de `docs/ux/tokens.md`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct CustomPalette {
    pub id: String,
    pub name: String,
    pub colors: BTreeMap<String, String>,
}

/// Préférences : colonnes masquées du graphe, hauteurs et repli des sections de `BranchSidebar`
/// (thème, palette, Halo viendront ensuite). La version 1 n'a que les colonnes.
#[derive(Debug, Default, Serialize, Deserialize)]
struct PreferencesFile {
    version: u32,
    #[serde(default)]
    hidden_columns: Vec<String>,
    #[serde(default)]
    section_heights: BTreeMap<String, u32>,
    #[serde(default)]
    collapsed_sections: Vec<String>,
    /// `BranchSidebar` replié en bande d'icônes (version 3 ; absent avant : déplié).
    #[serde(default)]
    panel_collapsed: bool,
    /// Action par défaut de `SyncButton` : `fetch_all`, `pull_ff_only` ou `pull_rebase` (version 4 ;
    /// absente avant : Fetch All).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    sync_action: Option<String>,
    /// Thème de l'interface : `dark`, `light` ou `system` (version 5 ; absent avant : System).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    theme: Option<String>,
    /// Palette unique des versions 6 à 8 : lue pour être reprise par les deux thèmes, jamais écrite.
    #[serde(default, skip_serializing)]
    palette: Option<String>,
    /// Palette du thème sombre : `neon`, `kraken` ou l'identifiant d'une palette personnelle (version 9 ; absente :
    /// Neon).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    dark_palette: Option<String>,
    /// Palette du thème clair : comme `dark_palette`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    light_palette: Option<String>,
    /// Halo (lueur du thème sombre) coché ou non (version 6 ; absent avant : coché).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    halo: Option<bool>,
    /// Largeurs réglées des colonnes refs, auteur, date et SHA du graphe, en pixels, par nom de colonne
    /// (`refs`, `author`, `date`, `sha`) ; version 7. Absent : largeurs par défaut.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    column_widths: BTreeMap<String, u32>,
    /// Affichage du diff d'un commit : `unified` ou `split` (version 8 ; absent avant : unifié).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    diff_layout: Option<String>,
}

/// Affichage du diff d'un commit tant que rien n'est mémorisé.
pub const DEFAULT_DIFF_LAYOUT: &str = "unified";

/// Palette de chaque thème tant que rien n'est mémorisé.
pub const DEFAULT_PALETTE: &str = "neon";

/// Palettes de l'interface, une par thème effectif, communes à tous les dépôts.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Palettes {
    pub dark: String,
    pub light: String,
}

/// Action par défaut de `SyncButton` tant que rien n'est mémorisé.
pub const DEFAULT_SYNC_ACTION: &str = "fetch_all";

/// Thème de l'interface tant que rien n'est mémorisé.
pub const DEFAULT_THEME: &str = "system";

/// Mise en page mémorisée des sections de `BranchSidebar`, commune à tous les dépôts.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct SectionLayout {
    /// Hauteur en pixels réglée par l'utilisateur, par identifiant de section (absente : défaut).
    pub heights: BTreeMap<String, u32>,
    /// Identifiants des sections repliées.
    pub collapsed: Vec<String>,
}

/// Dépôt récent : chemin et date de dernière ouverture (secondes depuis l'epoch).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct RecentRepository {
    pub path: PathBuf,
    pub last_opened: u64,
}

/// Format courant : `recent` du plus récent au plus ancien, sans doublon ; `collapsed_folders` :
/// par chemin de dépôt, les dossiers repliés de `BranchSidebar` (la version 2 n'en a pas) ;
/// `graph_widths` : par chemin de dépôt, la largeur du graphe réglée en pixels (absente avant la
/// version 4 ; sans entrée : défaut calculé).
#[derive(Debug, Serialize, Deserialize)]
struct RepositoriesFile {
    version: u32,
    recent: Vec<RecentRepository>,
    #[serde(default)]
    collapsed_folders: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    graph_widths: BTreeMap<String, u32>,
    /// Rattachement manuel d'un dépôt à un profil (identifiant), par chemin de dépôt : prioritaire sur
    /// les règles (absent avant la version 5).
    #[serde(default)]
    manual_profiles: BTreeMap<String, String>,
    /// Dossier parent du dernier clone réussi, quel que soit son profil (absent avant la version 6).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    last_clone_parent: Option<PathBuf>,
}

/// Format de la version 1 (S-1) : un seul dépôt mémorisé.
#[derive(Debug, Deserialize)]
struct RepositoriesFileV1 {
    last_repository: Option<PathBuf>,
}

/// Accès aux fichiers de données. Tout est lu et écrit sous `dir`, nulle part ailleurs.
#[derive(Debug, Clone)]
pub struct Store {
    dir: PathBuf,
}

impl Store {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Store { dir: dir.into() }
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    fn empty_repositories() -> RepositoriesFile {
        RepositoriesFile {
            version: REPOSITORIES_VERSION,
            recent: Vec::new(),
            collapsed_folders: BTreeMap::new(),
            graph_widths: BTreeMap::new(),
            manual_profiles: BTreeMap::new(),
            last_clone_parent: None,
        }
    }

    /// Contenu du fichier des dépôts, au format courant. Fichier absent, illisible ou d'une version
    /// inconnue : vide. Les versions 1 à 3 sont migrées à la lecture (la 2 sans état de dossiers,
    /// la 3 sans largeur du graphe).
    fn read_repositories(&self) -> RepositoriesFile {
        let file_path = self.dir.join(REPOSITORIES_FILE);
        let Ok(content) = fs::read_to_string(&file_path) else {
            return Self::empty_repositories();
        };
        let Ok(value) = serde_json::from_str::<serde_json::Value>(&content) else {
            return Self::empty_repositories();
        };
        match value.get("version").and_then(|v| v.as_u64()) {
            Some(2..=6) => serde_json::from_value::<RepositoriesFile>(value)
                .unwrap_or_else(|_| Self::empty_repositories()),
            Some(1) => {
                let Ok(old) = serde_json::from_value::<RepositoriesFileV1>(value) else {
                    return Self::empty_repositories();
                };
                let modified = fs::metadata(&file_path)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs());
                RepositoriesFile {
                    recent: old
                        .last_repository
                        .map(|path| {
                            vec![RecentRepository {
                                path,
                                last_opened: modified,
                            }]
                        })
                        .unwrap_or_default(),
                    ..Self::empty_repositories()
                }
            }
            _ => Self::empty_repositories(),
        }
    }

    fn write_repositories(&self, mut file: RepositoriesFile) -> io::Result<()> {
        file.version = REPOSITORIES_VERSION;
        let json = serde_json::to_string_pretty(&file).map_err(io::Error::other)?;
        self.write_atomically(REPOSITORIES_FILE, REPOSITORIES_VERSION, json.as_bytes())
    }

    /// Dépôts récents, du plus récent au plus ancien. Fichier absent, illisible ou d'une version
    /// inconnue : liste vide.
    pub fn recent_repositories(&self) -> Vec<RecentRepository> {
        self.read_repositories().recent
    }

    /// Dossiers repliés de `BranchSidebar` pour `repository` (clés `section:chemin`), dans l'ordre
    /// où ils ont été repliés. Les autres dépôts ont leurs propres états.
    pub fn collapsed_folders(&self, repository: &Path) -> Vec<String> {
        self.read_repositories()
            .collapsed_folders
            .remove(&repository.to_string_lossy().into_owned())
            .unwrap_or_default()
    }

    /// Replie (`collapsed`) ou déplie le dossier `folder` de `repository`.
    pub fn set_folder_collapsed(
        &self,
        repository: &Path,
        folder: &str,
        collapsed: bool,
    ) -> io::Result<()> {
        let mut file = self.read_repositories();
        let key = repository.to_string_lossy().into_owned();
        let folders = file.collapsed_folders.entry(key.clone()).or_default();
        if collapsed {
            if !folders.iter().any(|f| f == folder) {
                folders.push(folder.to_string());
            }
        } else {
            folders.retain(|f| f != folder);
        }
        if folders.is_empty() {
            file.collapsed_folders.remove(&key);
        }
        self.write_repositories(file)
    }

    /// Largeur du graphe réglée pour `repository`, en pixels ; `None` : défaut calculé. Les autres
    /// dépôts ont leur propre largeur.
    pub fn graph_width(&self, repository: &Path) -> Option<u32> {
        self.read_repositories()
            .graph_widths
            .get(repository.to_string_lossy().as_ref())
            .copied()
    }

    /// Mémorise la largeur du graphe de `repository` ; `None` la remet à son défaut calculé.
    pub fn set_graph_width(&self, repository: &Path, width: Option<u32>) -> io::Result<()> {
        let mut file = self.read_repositories();
        let key = repository.to_string_lossy().into_owned();
        match width {
            Some(w) => file.graph_widths.insert(key, w),
            None => file.graph_widths.remove(&key),
        };
        self.write_repositories(file)
    }

    /// Identifiant du profil auquel `repository` est rattaché à la main (Import local config, menu du
    /// badge) ; `None` : le dépôt suit les règles.
    pub fn manual_profile(&self, repository: &Path) -> Option<String> {
        self.read_repositories()
            .manual_profiles
            .get(repository.to_string_lossy().as_ref())
            .cloned()
    }

    /// Mémorise le rattachement manuel de `repository` à `profile_id` ; `None` l'efface.
    pub fn set_manual_profile(
        &self,
        repository: &Path,
        profile_id: Option<&str>,
    ) -> io::Result<()> {
        let mut file = self.read_repositories();
        let key = repository.to_string_lossy().into_owned();
        match profile_id {
            Some(id) => file.manual_profiles.insert(key, id.to_string()),
            None => file.manual_profiles.remove(&key),
        };
        self.write_repositories(file)
    }

    /// Dossier parent du dernier clone réussi ; `None` : aucun clone réussi auparavant.
    pub fn last_clone_parent(&self) -> Option<PathBuf> {
        self.read_repositories().last_clone_parent
    }

    /// Mémorise le dossier parent du dernier clone réussi.
    pub fn set_last_clone_parent(&self, parent: &Path) -> io::Result<()> {
        let mut file = self.read_repositories();
        file.last_clone_parent = Some(parent.to_path_buf());
        self.write_repositories(file)
    }

    /// Dernier dépôt ouvert (tête de la liste des récents).
    pub fn last_repository(&self) -> Option<PathBuf> {
        self.recent_repositories()
            .into_iter()
            .next()
            .map(|r| r.path)
    }

    /// Place `repository` en tête des récents (sans doublon), daté de `now`.
    pub fn record_opened(&self, repository: &Path, now: u64) -> io::Result<()> {
        let mut file = self.read_repositories();
        file.recent.retain(|r| r.path != repository);
        file.recent.insert(
            0,
            RecentRepository {
                path: repository.to_path_buf(),
                last_opened: now,
            },
        );
        self.write_repositories(file)
    }

    /// Retire `repository` des récents. Rien d'autre n'est touché : ni le disque, ni le rattachement manuel.
    pub fn remove_recent(&self, repository: &Path) -> io::Result<()> {
        let mut file = self.read_repositories();
        file.recent.retain(|r| r.path != repository);
        self.write_repositories(file)
    }

    /// Transfère de `old` vers `new` l'entrée de Recent (date gardée), le rattachement manuel et les états par
    /// dépôt. Un `new` déjà présent dans Recent est fusionné : jamais de doublon.
    pub fn relocate_repository(&self, old: &Path, new: &Path) -> io::Result<()> {
        if old == new {
            return Ok(());
        }
        let mut file = self.read_repositories();
        if let Some(index) = file.recent.iter().position(|r| r.path == old) {
            if file.recent.iter().any(|r| r.path == new) {
                file.recent.remove(index);
            } else {
                file.recent[index].path = new.to_path_buf();
            }
        }
        let (old_key, new_key) = (
            old.to_string_lossy().into_owned(),
            new.to_string_lossy().into_owned(),
        );
        if let Some(id) = file.manual_profiles.remove(&old_key) {
            file.manual_profiles.insert(new_key.clone(), id);
        }
        if let Some(folders) = file.collapsed_folders.remove(&old_key) {
            file.collapsed_folders.insert(new_key.clone(), folders);
        }
        if let Some(width) = file.graph_widths.remove(&old_key) {
            file.graph_widths.insert(new_key, width);
        }
        self.write_repositories(file)
    }

    /// Préférences au format courant. Fichier absent, illisible ou d'une version inconnue : vides.
    /// Les versions précédentes sont migrées à la lecture : un champ apparu depuis prend son défaut, et la
    /// palette unique des versions 6 à 8 devient celle des deux thèmes.
    fn read_preferences(&self) -> PreferencesFile {
        let Ok(content) = fs::read_to_string(self.dir.join(PREFERENCES_FILE)) else {
            return PreferencesFile::default();
        };
        match serde_json::from_str::<PreferencesFile>(&content) {
            Ok(mut file) if matches!(file.version, 1..=PREFERENCES_VERSION) => {
                if let Some(palette) = file.palette.take() {
                    file.dark_palette = Some(palette.clone());
                    file.light_palette = Some(palette);
                }
                file
            }
            _ => PreferencesFile::default(),
        }
    }

    fn write_preferences(&self, mut file: PreferencesFile) -> io::Result<()> {
        file.version = PREFERENCES_VERSION;
        let json = serde_json::to_string_pretty(&file).map_err(io::Error::other)?;
        self.write_atomically(PREFERENCES_FILE, PREFERENCES_VERSION, json.as_bytes())
    }

    /// Colonnes masquées du graphe. Fichier absent, illisible ou d'une version inconnue : aucune.
    pub fn hidden_columns(&self) -> Vec<String> {
        self.read_preferences().hidden_columns
    }

    /// Mémorise les colonnes masquées du graphe.
    pub fn set_hidden_columns(&self, columns: &[String]) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.hidden_columns = columns.to_vec();
        self.write_preferences(file)
    }

    /// Largeurs réglées des colonnes du graphe, par nom de colonne. Absentes : aucune (largeurs par défaut).
    pub fn column_widths(&self) -> BTreeMap<String, u32> {
        self.read_preferences().column_widths
    }

    /// Mémorise les largeurs réglées des colonnes du graphe (vide : toutes au défaut).
    pub fn set_column_widths(&self, widths: &BTreeMap<String, u32>) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.column_widths = widths.clone();
        self.write_preferences(file)
    }

    /// Hauteurs et repli des sections de `BranchSidebar`.
    pub fn section_layout(&self) -> SectionLayout {
        let file = self.read_preferences();
        SectionLayout {
            heights: file.section_heights,
            collapsed: file.collapsed_sections,
        }
    }

    /// Mémorise la hauteur de `section` ; `None` la remet à son défaut calculé.
    pub fn set_section_height(&self, section: &str, height: Option<u32>) -> io::Result<()> {
        let mut file = self.read_preferences();
        match height {
            Some(h) => file.section_heights.insert(section.to_string(), h),
            None => file.section_heights.remove(section),
        };
        self.write_preferences(file)
    }

    /// Replie (`collapsed`) ou déplie `section`.
    pub fn set_section_collapsed(&self, section: &str, collapsed: bool) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.collapsed_sections.retain(|s| s != section);
        if collapsed {
            file.collapsed_sections.push(section.to_string());
        }
        self.write_preferences(file)
    }

    /// `BranchSidebar` est-il replié en bande d'icônes ? Commun à tous les dépôts ; absent : non.
    pub fn panel_collapsed(&self) -> bool {
        self.read_preferences().panel_collapsed
    }

    /// Mémorise le repli (`true`) ou le dépliage du panneau `BranchSidebar`.
    pub fn set_panel_collapsed(&self, collapsed: bool) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.panel_collapsed = collapsed;
        self.write_preferences(file)
    }

    /// Action par défaut de `SyncButton`, commune à tous les dépôts ; absente : Fetch All.
    pub fn sync_action(&self) -> String {
        self.read_preferences()
            .sync_action
            .unwrap_or_else(|| DEFAULT_SYNC_ACTION.to_string())
    }

    /// Mémorise l'action par défaut de `SyncButton`.
    pub fn set_sync_action(&self, action: &str) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.sync_action = Some(action.to_string());
        self.write_preferences(file)
    }

    /// Thème de l'interface, commun à tous les dépôts ; absent : System.
    pub fn theme(&self) -> String {
        self.read_preferences()
            .theme
            .unwrap_or_else(|| DEFAULT_THEME.to_string())
    }

    /// Mémorise le thème de l'interface.
    pub fn set_theme(&self, theme: &str) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.theme = Some(theme.to_string());
        self.write_preferences(file)
    }

    /// Palettes du thème sombre et du thème clair ; absente : Neon.
    pub fn palettes(&self) -> Palettes {
        let file = self.read_preferences();
        let or_default = |palette: Option<String>| palette.unwrap_or(DEFAULT_PALETTE.to_string());
        Palettes {
            dark: or_default(file.dark_palette),
            light: or_default(file.light_palette),
        }
    }

    /// Mémorise les palettes des deux thèmes.
    pub fn set_palettes(&self, palettes: Palettes) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.dark_palette = Some(palettes.dark);
        file.light_palette = Some(palettes.light);
        self.write_preferences(file)
    }

    /// Affichage du diff d'un commit, commun à tous les dépôts ; absent : unifié.
    pub fn diff_layout(&self) -> String {
        self.read_preferences()
            .diff_layout
            .unwrap_or_else(|| DEFAULT_DIFF_LAYOUT.to_string())
    }

    /// Mémorise l'affichage du diff d'un commit.
    pub fn set_diff_layout(&self, layout: &str) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.diff_layout = Some(layout.to_string());
        self.write_preferences(file)
    }

    /// Halo coché ? Commun à tous les dépôts ; absent : coché.
    pub fn halo(&self) -> bool {
        self.read_preferences().halo.unwrap_or(true)
    }

    /// Mémorise l'état de la case Halo.
    pub fn set_halo(&self, halo: bool) -> io::Result<()> {
        let mut file = self.read_preferences();
        file.halo = Some(halo);
        self.write_preferences(file)
    }

    /// Profils dans leur ordre. Fichier absent, illisible ou d'une version inconnue : aucun.
    pub fn profiles(&self) -> Vec<Profile> {
        let Ok(content) = fs::read_to_string(self.dir.join(PROFILES_FILE)) else {
            return Vec::new();
        };
        match serde_json::from_str::<ProfilesFile>(&content) {
            Ok(file) if matches!(file.version, 1..=PROFILES_VERSION) => file.profiles,
            _ => Vec::new(),
        }
    }

    /// Remplace la liste des profils (l'ordre donné est l'ordre mémorisé).
    pub fn set_profiles(&self, profiles: &[Profile]) -> io::Result<()> {
        let file = ProfilesFile {
            version: PROFILES_VERSION,
            profiles: profiles.to_vec(),
        };
        let json = serde_json::to_string_pretty(&file).map_err(io::Error::other)?;
        self.write_atomically(PROFILES_FILE, PROFILES_VERSION, json.as_bytes())
    }

    /// Palettes personnelles. Fichier absent : aucune. Fichier illisible ou d'une version inconnue : une erreur, et non
    /// une liste vide, pour qu'une écriture qui part de cette liste n'efface pas les palettes qu'il contient encore.
    pub fn custom_palettes(&self) -> io::Result<Vec<CustomPalette>> {
        let content = match fs::read_to_string(self.dir.join(PALETTES_FILE)) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
            content => content?,
        };
        let file = serde_json::from_str::<PalettesFile>(&content)?;
        if !matches!(file.version, 1..=PALETTES_VERSION) {
            return Err(io::Error::other(format!(
                "{PALETTES_FILE} has an unknown version."
            )));
        }
        Ok(file.palettes)
    }

    /// Remplace la liste des palettes personnelles.
    pub fn set_custom_palettes(&self, palettes: &[CustomPalette]) -> io::Result<()> {
        let file = PalettesFile {
            version: PALETTES_VERSION,
            palettes: palettes.to_vec(),
        };
        let json = serde_json::to_string_pretty(&file).map_err(io::Error::other)?;
        self.write_atomically(PALETTES_FILE, PALETTES_VERSION, json.as_bytes())
    }

    /// Champ `version` du fichier `name` ; `None` si le fichier est absent, illisible ou sans `version`
    /// (comportement « vide » inchangé).
    fn file_version(&self, name: &str) -> Option<u64> {
        let content = fs::read_to_string(self.dir.join(name)).ok()?;
        let value = serde_json::from_str::<serde_json::Value>(&content).ok()?;
        value.get("version")?.as_u64()
    }

    /// Refuse un fichier dont le `version` dépasse `known`.
    fn guard(&self, name: &'static str, known: u32) -> Result<(), DataTooNew> {
        match self.file_version(name) {
            Some(found) if found > u64::from(known) => Err(DataTooNew {
                file: name,
                found: u32::try_from(found).unwrap_or(u32::MAX),
                known,
            }),
            _ => Ok(()),
        }
    }

    /// Examine les fichiers de données sans rien écrire : `DataTooNew` si l'un d'eux a un `version`
    /// supérieur à celui que cette version connaît.
    pub fn check_compatibility(&self) -> Result<(), DataTooNew> {
        self.guard(REPOSITORIES_FILE, REPOSITORIES_VERSION)?;
        self.guard(PREFERENCES_FILE, PREFERENCES_VERSION)?;
        self.guard(PROFILES_FILE, PROFILES_VERSION)?;
        self.guard(PALETTES_FILE, PALETTES_VERSION)
    }

    /// Avant de remplacer un fichier de version `n` inférieure à la courante : copie `<nom>.v<n>.bak` (une copie
    /// déjà présente est remplacée), puis ne garde que les `BACKUPS_KEPT` copies de plus grand `n`.
    fn back_up_before_migration(&self, name: &str, current: u32) -> io::Result<()> {
        let Some(found) = self.file_version(name) else {
            return Ok(());
        };
        if found >= u64::from(current) {
            return Ok(());
        }
        let stem = name.strip_suffix(".json").unwrap_or(name);
        fs::copy(
            self.dir.join(name),
            self.dir.join(format!("{stem}.v{found}.bak")),
        )?;
        let prefix = format!("{stem}.v");
        let mut copies: Vec<(u64, PathBuf)> = fs::read_dir(&self.dir)?
            .filter_map(Result::ok)
            .filter_map(|entry| {
                let file_name = entry.file_name().to_string_lossy().into_owned();
                let number = file_name
                    .strip_prefix(&prefix)?
                    .strip_suffix(".bak")?
                    .parse::<u64>()
                    .ok()?;
                Some((number, entry.path()))
            })
            .collect();
        copies.sort_by_key(|(number, _)| std::cmp::Reverse(*number));
        for (_, path) in copies.into_iter().skip(BACKUPS_KEPT) {
            let _ = fs::remove_file(path);
        }
        Ok(())
    }

    /// Écrit dans un fichier temporaire du même dossier, puis le renomme. Refuse (`DataTooNew`, rien d'écrit)
    /// un fichier de version supérieure ; copie l'ancien format en `.bak` avant de le remplacer.
    fn write_atomically(&self, name: &'static str, version: u32, bytes: &[u8]) -> io::Result<()> {
        self.guard(name, version)?;
        fs::create_dir_all(&self.dir)?;
        self.back_up_before_migration(name, version)?;
        let temporary = self.dir.join(format!(".{name}.tmp"));
        let result =
            fs::write(&temporary, bytes).and_then(|()| fs::rename(&temporary, self.dir.join(name)));
        if result.is_err() {
            let _ = fs::remove_file(&temporary);
        }
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            use std::sync::atomic::{AtomicU32, Ordering};
            static N: AtomicU32 = AtomicU32::new(0);
            let dir = std::env::temp_dir().join(format!(
                "octogit-store-test-{}-{}",
                std::process::id(),
                N.fetch_add(1, Ordering::SeqCst)
            ));
            fs::create_dir_all(&dir).unwrap();
            TempDir(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn palettes(dark: &str, light: &str) -> Palettes {
        Palettes {
            dark: dark.to_string(),
            light: light.to_string(),
        }
    }

    fn both(palette: &str) -> Palettes {
        palettes(palette, palette)
    }

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    fn paths(store: &Store) -> Vec<PathBuf> {
        store
            .recent_repositories()
            .into_iter()
            .map(|r| r.path)
            .collect()
    }

    #[test]
    fn reads_back_the_last_repository() {
        let tmp = TempDir::new();
        let store = Store::new(tmp.0.join("data"));
        store.record_opened(Path::new("/some/repo"), 1_000).unwrap();
        assert_eq!(store.last_repository(), Some(PathBuf::from("/some/repo")));
    }

    #[test]
    fn reopening_a_repository_moves_it_first_without_duplicate() {
        let tmp = TempDir::new();
        let store = Store::new(tmp.0.join("data"));
        store.record_opened(Path::new("/a"), 100).unwrap();
        store.record_opened(Path::new("/b"), 200).unwrap();
        store.record_opened(Path::new("/c"), 300).unwrap();
        assert_eq!(
            paths(&store),
            [PathBuf::from("/c"), "/b".into(), "/a".into()]
        );
        store.record_opened(Path::new("/a"), 400).unwrap();
        assert_eq!(
            paths(&store),
            [PathBuf::from("/a"), "/c".into(), "/b".into()]
        );
        let recent = store.recent_repositories();
        assert_eq!(recent[0].last_opened, 400);
        assert_eq!(recent[1].last_opened, 300);
        assert_eq!(store.last_repository(), Some(PathBuf::from("/a")));
    }

    #[test]
    fn recent_list_survives_a_new_store_on_the_same_folder() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        Store::new(&data).record_opened(Path::new("/a"), 1).unwrap();
        Store::new(&data).record_opened(Path::new("/b"), 2).unwrap();
        assert_eq!(
            paths(&Store::new(&data)),
            [PathBuf::from("/b"), "/a".into()]
        );
    }

    #[test]
    fn version_1_file_is_migrated_to_the_recent_list() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v1.json"),
        )
        .unwrap();
        assert_eq!(paths(&store), [PathBuf::from("/work/legacy-repo")]);
        assert_eq!(
            store.last_repository(),
            Some(PathBuf::from("/work/legacy-repo"))
        );
        store.record_opened(Path::new("/new"), 5).unwrap();
        assert_eq!(
            paths(&store),
            [PathBuf::from("/new"), "/work/legacy-repo".into()]
        );
    }

    #[test]
    fn file_has_a_version_and_no_temporary_file_is_left() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let store = Store::new(&data);
        store.record_opened(Path::new("/a"), 1).unwrap();
        store.record_opened(Path::new("/b"), 2).unwrap();
        assert_eq!(names(&data), vec![REPOSITORIES_FILE.to_string()]);
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(REPOSITORIES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], REPOSITORIES_VERSION);
        assert_eq!(json["recent"][0]["path"], "/b");
        assert_eq!(json["recent"][0]["last_opened"], 2);
        assert_eq!(json["recent"][1]["path"], "/a");
    }

    #[test]
    fn missing_file_means_no_repository() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.record_opened(Path::new("/a"), 1).unwrap();
        assert_eq!(store.last_repository(), Some(PathBuf::from("/a")));
        fs::remove_file(tmp.0.join(REPOSITORIES_FILE)).unwrap();
        assert_eq!(store.last_repository(), None);
    }

    #[test]
    fn unreadable_or_foreign_version_file_means_no_repository() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.record_opened(Path::new("/a"), 1).unwrap();
        assert_eq!(store.last_repository(), Some(PathBuf::from("/a")));
        fs::write(tmp.0.join(REPOSITORIES_FILE), "{ not json").unwrap();
        assert_eq!(store.last_repository(), None);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            r#"{"version": 999, "recent": [{"path": "/a", "last_opened": 1}]}"#,
        )
        .unwrap();
        assert_eq!(store.last_repository(), None);
    }

    #[test]
    fn hidden_columns_are_empty_by_default_and_survive_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert!(Store::new(&data).hidden_columns().is_empty());
        let columns = vec!["date".to_string(), "sha".to_string()];
        Store::new(&data).set_hidden_columns(&columns).unwrap();
        assert_eq!(Store::new(&data).hidden_columns(), columns);
        Store::new(&data).set_hidden_columns(&[]).unwrap();
        assert!(Store::new(&data).hidden_columns().is_empty());
    }

    #[test]
    fn organiser_l_espace_ca_19_column_widths_survive_a_new_store_and_keep_the_other_preferences() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert!(Store::new(&data).column_widths().is_empty());
        let store = Store::new(&data);
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_theme("light").unwrap();
        let widths = BTreeMap::from([("refs".to_string(), 260), ("date".to_string(), 90)]);
        store.set_column_widths(&widths).unwrap();
        assert_eq!(Store::new(&data).column_widths(), widths);
        assert_eq!(Store::new(&data).hidden_columns(), ["sha"]);
        assert_eq!(Store::new(&data).theme(), "light");
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(
            json["column_widths"],
            serde_json::json!({ "date": 90, "refs": 260 })
        );
        Store::new(&data).set_hidden_columns(&[]).unwrap();
        assert_eq!(Store::new(&data).column_widths(), widths);
        Store::new(&data)
            .set_column_widths(&BTreeMap::new())
            .unwrap();
        assert!(Store::new(&data).column_widths().is_empty());
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert!(json.get("column_widths").is_none());
    }

    #[test]
    fn organiser_l_espace_ca_19_version_6_preferences_are_read_without_loss_and_gain_widths() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v6.json"),
        )
        .unwrap();
        assert!(store.column_widths().is_empty());
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.theme(), "light");
        assert_eq!(store.palettes(), both("kraken"));
        assert!(!store.halo());
        store
            .set_column_widths(&BTreeMap::from([("author".to_string(), 200)]))
            .unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(store.column_widths()["author"], 200);
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().heights["local"], 192);
        assert_eq!(store.palettes(), both("kraken"));
        assert!(!store.halo());
    }

    #[test]
    fn preferences_file_has_a_version_and_leaves_no_temporary_file() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let store = Store::new(&data);
        store.set_hidden_columns(&["author".to_string()]).unwrap();
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        assert_eq!(names(&data), vec![PREFERENCES_FILE.to_string()]);
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(json["hidden_columns"], serde_json::json!(["sha"]));
    }

    #[test]
    fn version_1_preferences_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v1.json"),
        )
        .unwrap();
        assert_eq!(store.hidden_columns(), ["author", "sha"]);
        store.set_hidden_columns(&["date".to_string()]).unwrap();
        assert_eq!(store.hidden_columns(), ["date"]);
    }

    #[test]
    fn section_heights_and_collapse_survive_a_new_store_and_keep_hidden_columns() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).section_layout(), SectionLayout::default());
        let store = Store::new(&data);
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_section_height("local", Some(192)).unwrap();
        store.set_section_height("remote:origin", Some(72)).unwrap();
        store.set_section_collapsed("tags", true).unwrap();
        store.set_section_collapsed("stashes", true).unwrap();
        store.set_section_collapsed("tags", true).unwrap();
        let again = Store::new(&data).section_layout();
        assert_eq!(again.heights["local"], 192);
        assert_eq!(again.heights["remote:origin"], 72);
        assert_eq!(again.collapsed, ["stashes", "tags"]);
        assert_eq!(Store::new(&data).hidden_columns(), ["sha"]);
        let store = Store::new(&data);
        store.set_section_height("local", None).unwrap();
        store.set_section_collapsed("tags", false).unwrap();
        store.set_hidden_columns(&[]).unwrap();
        let layout = Store::new(&data).section_layout();
        assert!(!layout.heights.contains_key("local"));
        assert_eq!(layout.heights["remote:origin"], 72);
        assert_eq!(layout.collapsed, ["stashes"]);
    }

    #[test]
    fn panel_collapse_survives_a_new_store_and_keeps_the_other_preferences() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert!(!Store::new(&data).panel_collapsed());
        let store = Store::new(&data);
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_section_collapsed("tags", true).unwrap();
        store.set_panel_collapsed(true).unwrap();
        assert!(Store::new(&data).panel_collapsed());
        assert_eq!(Store::new(&data).hidden_columns(), ["sha"]);
        assert_eq!(Store::new(&data).section_layout().collapsed, ["tags"]);
        Store::new(&data).set_panel_collapsed(false).unwrap();
        assert!(!Store::new(&data).panel_collapsed());
    }

    #[test]
    fn synchroniser_ca_2_sync_action_defaults_to_fetch_all_and_survives_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).sync_action(), "fetch_all");
        let store = Store::new(&data);
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_panel_collapsed(true).unwrap();
        store.set_sync_action("pull_rebase").unwrap();
        assert_eq!(Store::new(&data).sync_action(), "pull_rebase");
        assert_eq!(Store::new(&data).hidden_columns(), ["sha"]);
        assert!(Store::new(&data).panel_collapsed());
        Store::new(&data).set_sync_action("fetch_all").unwrap();
        assert_eq!(Store::new(&data).sync_action(), "fetch_all");
    }

    #[test]
    fn synchroniser_ca_2_preferences_of_versions_1_to_3_are_migrated_to_version_4_with_fetch_all() {
        for (name, example) in [
            ("v1", include_str!("../tests-data/preferences-v1.json")),
            ("v2", include_str!("../tests-data/preferences-v2.json")),
            ("v3", include_str!("../tests-data/preferences-v3.json")),
        ] {
            let tmp = TempDir::new();
            let store = Store::new(&tmp.0);
            fs::write(tmp.0.join(PREFERENCES_FILE), example).unwrap();
            assert_eq!(store.sync_action(), "fetch_all", "{name}");
            store.set_sync_action("pull_ff_only").unwrap();
            let json: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                    .unwrap();
            assert_eq!(json["version"], PREFERENCES_VERSION, "{name}");
            assert_eq!(json["sync_action"], "pull_ff_only", "{name}");
            assert!(!store.hidden_columns().is_empty(), "{name}");
        }
    }

    #[test]
    fn synchroniser_ca_2_version_4_preferences_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v4.json"),
        )
        .unwrap();
        assert_eq!(store.sync_action(), "pull_rebase");
        assert!(store.panel_collapsed());
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
    }

    #[test]
    fn choisir_l_apparence_ca_5_ca_10_theme_defaults_to_system_and_survives_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).theme(), "system");
        let store = Store::new(&data);
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_sync_action("pull_rebase").unwrap();
        store.set_theme("light").unwrap();
        assert_eq!(Store::new(&data).theme(), "light");
        assert_eq!(Store::new(&data).hidden_columns(), ["sha"]);
        assert_eq!(Store::new(&data).sync_action(), "pull_rebase");
        Store::new(&data).set_theme("dark").unwrap();
        assert_eq!(Store::new(&data).theme(), "dark");
    }

    #[test]
    fn choisir_l_apparence_ca_10_version_4_preferences_are_read_without_loss_and_written_as_version_5(
    ) {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v4.json"),
        )
        .unwrap();
        assert_eq!(store.theme(), "system");
        store.set_theme("dark").unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(json["theme"], "dark");
        assert_eq!(store.sync_action(), "pull_rebase");
        assert!(store.panel_collapsed());
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
    }

    #[test]
    fn choisir_l_apparence_ca_5_palette_defaults_to_neon_and_halo_to_checked() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).palettes(), both("neon"));
        assert!(Store::new(&data).halo());
        let store = Store::new(&data);
        store.set_theme("dark").unwrap();
        assert_eq!(store.palettes(), both("neon"));
        assert!(store.halo());
    }

    #[test]
    fn choisir_l_apparence_ca_10_palette_and_halo_survive_a_new_store_halo_off_included() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let store = Store::new(&data);
        store.set_theme("light").unwrap();
        store.set_palettes(palettes("neon", "kraken")).unwrap();
        store.set_halo(false).unwrap();
        assert_eq!(Store::new(&data).palettes(), palettes("neon", "kraken"));
        assert!(!Store::new(&data).halo());
        assert_eq!(Store::new(&data).theme(), "light");
        Store::new(&data).set_halo(true).unwrap();
        Store::new(&data)
            .set_palettes(palettes("kraken", "neon"))
            .unwrap();
        assert!(Store::new(&data).halo());
        assert_eq!(Store::new(&data).palettes(), palettes("kraken", "neon"));
    }

    #[test]
    fn choisir_l_apparence_ca_10_version_5_preferences_are_read_without_loss_and_written_as_the_current_version(
    ) {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v5.json"),
        )
        .unwrap();
        assert_eq!(store.palettes(), both("neon"));
        assert!(store.halo());
        assert_eq!(store.theme(), "light");
        store.set_palettes(palettes("kraken", "neon")).unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(json["dark_palette"], "kraken");
        assert_eq!(json["light_palette"], "neon");
        assert_eq!(json["theme"], "light");
        assert_eq!(store.sync_action(), "pull_rebase");
        assert!(store.panel_collapsed());
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
    }

    fn palette(id: &str, name: &str) -> CustomPalette {
        CustomPalette {
            id: id.into(),
            name: name.into(),
            colors: BTreeMap::from([("surface".into(), "#101418".into())]),
        }
    }

    #[test]
    fn personnaliser_les_palettes_ca_10_custom_palettes_survive_a_new_store_in_their_own_versioned_file(
    ) {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).custom_palettes().unwrap(), []);
        let both = [
            palette("custom-1", "Ocean"),
            palette("custom-2", "Été 日本"),
        ];
        Store::new(&data).set_custom_palettes(&both).unwrap();
        assert_eq!(Store::new(&data).custom_palettes().unwrap(), both);
        assert_eq!(names(&data), [PALETTES_FILE]);
        let json = json_of(&data, PALETTES_FILE);
        assert_eq!(json["version"], PALETTES_VERSION);
        assert_eq!(json["palettes"][0]["colors"]["surface"], "#101418");
    }

    #[test]
    fn personnaliser_les_palettes_ca_10_an_unreadable_palettes_file_is_an_error_not_an_empty_list()
    {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        for content in ["{ not json", r#"{"version": 0, "palettes": []}"#] {
            fs::write(tmp.0.join(PALETTES_FILE), content).unwrap();
            assert!(store.custom_palettes().is_err(), "{content}");
        }
    }

    #[test]
    fn personnaliser_les_palettes_ca_10_version_1_palettes_example_file_is_read() {
        let tmp = TempDir::new();
        fs::write(
            tmp.0.join(PALETTES_FILE),
            include_str!("../tests-data/palettes-v1.json"),
        )
        .unwrap();
        let read = Store::new(&tmp.0).custom_palettes().unwrap();
        assert_eq!(read, [palette("custom-1", "Ocean")]);
    }

    #[test]
    fn explorer_l_historique_ca_60_diff_layout_defaults_to_unified_and_survives_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert_eq!(Store::new(&data).diff_layout(), "unified");
        Store::new(&data).set_diff_layout("split").unwrap();
        assert_eq!(Store::new(&data).diff_layout(), "split");
        Store::new(&data).set_diff_layout("unified").unwrap();
        assert_eq!(Store::new(&data).diff_layout(), "unified");
    }

    #[test]
    fn explorer_l_historique_ca_60_version_7_preferences_are_read_without_loss_and_written_as_the_current_version(
    ) {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v7.json"),
        )
        .unwrap();
        assert_eq!(store.diff_layout(), "unified");
        store.set_diff_layout("split").unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(json["diff_layout"], "split");
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().heights["local"], 192);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
        assert!(store.panel_collapsed());
        assert_eq!(store.sync_action(), "pull_rebase");
        assert_eq!(store.theme(), "light");
        assert_eq!(store.palettes(), both("kraken"));
        assert!(!store.halo());
        assert_eq!(store.column_widths()["refs"], 260);
    }

    #[test]
    fn choisir_l_apparence_ca_27_the_single_palette_of_version_8_goes_to_both_themes_without_loss()
    {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        let old = include_str!("../tests-data/preferences-v8.json");
        fs::write(tmp.0.join(PREFERENCES_FILE), old).unwrap();
        assert_eq!(store.palettes(), both("kraken"));

        // Un autre réglage suffit à réécrire le fichier : la palette reprise n'est pas perdue.
        store.set_theme("dark").unwrap();
        assert_eq!(store.palettes(), both("kraken"));
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], 9);
        assert_eq!(json["dark_palette"], "kraken");
        assert_eq!(json["light_palette"], "kraken");
        assert!(json.get("palette").is_none());
        assert_eq!(
            fs::read(tmp.0.join("preferences.v8.bak")).unwrap(),
            old.as_bytes()
        );

        store.set_palettes(palettes("neon", "kraken")).unwrap();
        assert_eq!(Store::new(&tmp.0).palettes(), palettes("neon", "kraken"));
        assert_eq!(store.diff_layout(), "split");
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().heights["local"], 192);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
        assert!(store.panel_collapsed());
        assert_eq!(store.sync_action(), "pull_rebase");
        assert!(!store.halo());
        assert_eq!(store.column_widths()["refs"], 260);
    }

    #[test]
    fn version_2_preferences_are_migrated_then_written_as_the_current_version() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v2.json"),
        )
        .unwrap();
        assert!(!store.panel_collapsed());
        store.set_panel_collapsed(true).unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().heights["local"], 192);
    }

    #[test]
    fn version_3_preferences_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v3.json"),
        )
        .unwrap();
        assert!(store.panel_collapsed());
        assert_eq!(store.hidden_columns(), ["date"]);
        assert_eq!(store.section_layout().collapsed, ["tags"]);
    }

    #[test]
    fn version_1_preferences_are_migrated_then_written_as_the_current_version() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v1.json"),
        )
        .unwrap();
        assert_eq!(store.section_layout(), SectionLayout::default());
        store.set_section_height("local", Some(120)).unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PREFERENCES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], PREFERENCES_VERSION);
        assert_eq!(store.hidden_columns(), ["author", "sha"]);
        assert_eq!(store.section_layout().heights["local"], 120);
    }

    #[test]
    fn version_2_preferences_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            include_str!("../tests-data/preferences-v2.json"),
        )
        .unwrap();
        assert_eq!(store.hidden_columns(), ["date"]);
        let layout = store.section_layout();
        assert_eq!(layout.heights["local"], 192);
        assert_eq!(layout.heights["remote:origin"], 72);
        assert_eq!(layout.collapsed, ["tags"]);
    }

    #[test]
    fn unreadable_or_foreign_version_preferences_mean_no_hidden_column() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(tmp.0.join(PREFERENCES_FILE), "{ not json").unwrap();
        assert!(store.hidden_columns().is_empty());
        fs::write(
            tmp.0.join(PREFERENCES_FILE),
            r#"{"version": 999, "hidden_columns": ["author"]}"#,
        )
        .unwrap();
        assert!(store.hidden_columns().is_empty());
    }

    #[test]
    fn preferences_do_not_touch_the_repositories_file() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.record_opened(Path::new("/a"), 1).unwrap();
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        assert_eq!(store.last_repository(), Some(PathBuf::from("/a")));
    }

    fn sample(id: &str, name: &str) -> octogit_identity::Profile {
        octogit_identity::Profile {
            id: id.into(),
            name: name.into(),
            color: 3,
            user_name: "Jean-Alexandre Gautreau".into(),
            user_email: format!("{id}@pro-company.fr"),
            sign_commits: true,
            ssh_key_path: "~/.ssh/id_ed25519_pro".into(),
            delete_worktree_branch: true,
            rules: vec![],
        }
    }

    fn rule(kind: octogit_identity::RuleKind, pattern: &str) -> octogit_identity::MatchingRule {
        octogit_identity::MatchingRule {
            kind,
            pattern: pattern.into(),
        }
    }

    #[test]
    fn rules_are_persisted_with_their_type_and_a_removed_rule_stays_removed() {
        use octogit_identity::RuleKind::{Path as PathRule, RemoteOwner};
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let mut pro = sample("p1", "Pro");
        pro.rules = vec![
            rule(PathRule, "~/Dev/Pro/**"),
            rule(RemoteOwner, "github.com/pro-company/*"),
        ];
        Store::new(&data).set_profiles(&[pro.clone()]).unwrap();
        assert_eq!(Store::new(&data).profiles(), [pro.clone()]);
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(PROFILES_FILE)).unwrap()).unwrap();
        assert_eq!(json["profiles"][0]["rules"][1]["kind"], "remote_owner");
        pro.rules.remove(0);
        Store::new(&data).set_profiles(&[pro.clone()]).unwrap();
        assert_eq!(
            Store::new(&data).profiles()[0].rules,
            [rule(RemoteOwner, "github.com/pro-company/*")]
        );
    }

    #[test]
    fn version_2_profiles_example_file_is_read_with_its_rules() {
        use octogit_identity::RuleKind::{Path as PathRule, RemoteOwner};
        let tmp = TempDir::new();
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v2.json"),
        )
        .unwrap();
        let profiles = Store::new(&tmp.0).profiles();
        assert_eq!(
            profiles[0].rules,
            [
                rule(PathRule, "~/Dev/Pro/**"),
                rule(RemoteOwner, "github.com/pro-company/*")
            ]
        );
        assert!(profiles[1].rules.is_empty());
    }

    #[test]
    fn version_1_profiles_have_no_rules_and_are_upgraded_to_the_current_version_on_write() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v1.json"),
        )
        .unwrap();
        let profiles = store.profiles();
        assert!(profiles.iter().all(|p| p.rules.is_empty()));
        store.set_profiles(&profiles).unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PROFILES_FILE)).unwrap()).unwrap();
        assert_eq!(json["version"], PROFILES_VERSION);
    }

    #[test]
    fn utiliser_les_worktrees_ca_15_version_2_profiles_are_kept_as_they_are_with_the_box_checked() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        let old = include_str!("../tests-data/profiles-v2.json");
        fs::write(tmp.0.join(PROFILES_FILE), old).unwrap();
        let mut profiles = store.profiles();
        assert_eq!(profiles.len(), 2);
        assert!(profiles.iter().all(|p| p.delete_worktree_branch));
        profiles[1].delete_worktree_branch = false;
        store.set_profiles(&profiles).unwrap();
        assert_eq!(Store::new(&tmp.0).profiles(), profiles);

        // Hors du champ ajouté, chaque profil est celui du fichier d'avant.
        let mut json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(PROFILES_FILE)).unwrap()).unwrap();
        assert_eq!(json["version"], PROFILES_VERSION);
        for profile in json["profiles"].as_array_mut().unwrap() {
            let removed = profile
                .as_object_mut()
                .unwrap()
                .remove("delete_worktree_branch");
            assert!(removed.is_some());
        }
        let old: serde_json::Value = serde_json::from_str(old).unwrap();
        assert_eq!(json["profiles"], old["profiles"]);
    }

    #[test]
    fn profiles_are_empty_by_default_and_survive_a_new_store_exactly_and_in_order() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        assert!(Store::new(&data).profiles().is_empty());
        let mut unsigned = sample("p2", "Perso");
        unsigned.sign_commits = false;
        unsigned.color = 5;
        let profiles = vec![sample("p1", "Pro"), unsigned, sample("p3", "Client X")];
        Store::new(&data).set_profiles(&profiles).unwrap();
        assert_eq!(Store::new(&data).profiles(), profiles);
        let reordered = vec![
            profiles[0].clone(),
            profiles[2].clone(),
            profiles[1].clone(),
        ];
        Store::new(&data).set_profiles(&reordered).unwrap();
        assert_eq!(Store::new(&data).profiles(), reordered);
    }

    #[test]
    fn profiles_file_has_a_version_and_leaves_no_temporary_file() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let store = Store::new(&data);
        store.set_profiles(&[sample("p1", "Pro")]).unwrap();
        store
            .set_profiles(&[sample("p1", "Pro"), sample("p2", "Perso")])
            .unwrap();
        assert_eq!(names(&data), vec![PROFILES_FILE.to_string()]);
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(data.join(PROFILES_FILE)).unwrap()).unwrap();
        assert_eq!(json["version"], PROFILES_VERSION);
        assert_eq!(json["profiles"][1]["id"], "p2");
        assert_eq!(json["profiles"][0]["user_email"], "p1@pro-company.fr");
    }

    #[test]
    fn version_1_profiles_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v1.json"),
        )
        .unwrap();
        let profiles = store.profiles();
        assert_eq!(profiles.len(), 2);
        assert_eq!(profiles[0].name, "Pro");
        assert_eq!(profiles[0].color, 2);
        assert!(profiles[0].sign_commits);
        assert_eq!(profiles[1].user_email, "jag@perso.dev");
        assert!(!profiles[1].sign_commits);
    }

    #[test]
    fn unreadable_or_foreign_version_profiles_mean_no_profile() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(tmp.0.join(PROFILES_FILE), "{ not json").unwrap();
        assert!(store.profiles().is_empty());
        fs::write(
            tmp.0.join(PROFILES_FILE),
            r#"{"version": 999, "profiles": []}"#,
        )
        .unwrap();
        assert!(store.profiles().is_empty());
    }

    #[test]
    fn profiles_do_not_touch_the_other_files() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.record_opened(Path::new("/a"), 1).unwrap();
        store.set_hidden_columns(&["sha".to_string()]).unwrap();
        store.set_profiles(&[sample("p1", "Pro")]).unwrap();
        assert_eq!(store.last_repository(), Some(PathBuf::from("/a")));
        assert_eq!(store.hidden_columns(), ["sha"]);
        assert_eq!(store.profiles().len(), 1);
    }

    #[test]
    fn demarrer_un_depot_ca_7_relocating_moves_recent_date_manual_profile_and_states() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let (old, new, other) = (Path::new("/old"), Path::new("/new"), Path::new("/other"));
        let store = Store::new(&data);
        store.record_opened(old, 10).unwrap();
        store.record_opened(other, 20).unwrap();
        store.set_manual_profile(old, Some("perso")).unwrap();
        store.set_folder_collapsed(old, "local:feat", true).unwrap();
        store.set_graph_width(old, Some(250)).unwrap();
        store.relocate_repository(old, new).unwrap();
        let fresh = Store::new(&data);
        let recent = fresh.recent_repositories();
        let seen: Vec<(PathBuf, u64)> = recent
            .into_iter()
            .map(|r| (r.path, r.last_opened))
            .collect();
        assert_eq!(
            seen,
            [(PathBuf::from("/other"), 20), (PathBuf::from("/new"), 10)]
        );
        assert_eq!(fresh.manual_profile(new).as_deref(), Some("perso"));
        assert_eq!(fresh.manual_profile(old), None);
        assert_eq!(fresh.collapsed_folders(new), ["local:feat"]);
        assert!(fresh.collapsed_folders(old).is_empty());
        assert_eq!(fresh.graph_width(new), Some(250));
        assert_eq!(fresh.graph_width(old), None);
    }

    #[test]
    fn demarrer_un_depot_ca_7_relocating_onto_a_known_path_never_duplicates_it() {
        let tmp = TempDir::new();
        let store = Store::new(tmp.0.join("data"));
        store.record_opened(Path::new("/old"), 10).unwrap();
        store.record_opened(Path::new("/new"), 20).unwrap();
        store
            .relocate_repository(Path::new("/old"), Path::new("/new"))
            .unwrap();
        let recent = store.recent_repositories();
        assert_eq!(recent.len(), 1);
        assert_eq!(recent[0].path, PathBuf::from("/new"));
    }

    #[test]
    fn demarrer_un_depot_ca_7_removing_a_recent_keeps_the_manual_profile_and_the_disk() {
        let tmp = TempDir::new();
        let folder = tmp.0.join("repo");
        std::fs::create_dir_all(&folder).unwrap();
        std::fs::write(folder.join("f.txt"), "x").unwrap();
        let data = tmp.0.join("data");
        let store = Store::new(&data);
        store.record_opened(&folder, 10).unwrap();
        store.record_opened(Path::new("/b"), 5).unwrap();
        store.record_opened(&folder, 11).unwrap();
        store.set_manual_profile(&folder, Some("perso")).unwrap();
        store.remove_recent(&folder).unwrap();
        let fresh = Store::new(&data);
        assert_eq!(fresh.last_repository(), Some(PathBuf::from("/b")));
        assert_eq!(fresh.recent_repositories().len(), 1);
        assert_eq!(fresh.manual_profile(&folder).as_deref(), Some("perso"));
        assert_eq!(std::fs::read_to_string(folder.join("f.txt")).unwrap(), "x");
    }

    #[test]
    fn collapsed_folders_are_kept_per_repository_across_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let (a, b) = (Path::new("/a"), Path::new("/b"));
        assert!(Store::new(&data).collapsed_folders(a).is_empty());
        let store = Store::new(&data);
        store.set_folder_collapsed(a, "local:feat", true).unwrap();
        store.set_folder_collapsed(a, "tags:v1", true).unwrap();
        store.set_folder_collapsed(a, "local:feat", true).unwrap();
        assert_eq!(
            Store::new(&data).collapsed_folders(a),
            ["local:feat", "tags:v1"]
        );
        assert!(Store::new(&data).collapsed_folders(b).is_empty());
        Store::new(&data)
            .set_folder_collapsed(b, "local:feat", true)
            .unwrap();
        Store::new(&data)
            .set_folder_collapsed(a, "local:feat", false)
            .unwrap();
        assert_eq!(Store::new(&data).collapsed_folders(a), ["tags:v1"]);
        assert_eq!(Store::new(&data).collapsed_folders(b), ["local:feat"]);
    }

    #[test]
    fn folder_states_and_recent_list_do_not_erase_each_other() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store
            .set_folder_collapsed(Path::new("/a"), "local:feat", true)
            .unwrap();
        store.record_opened(Path::new("/a"), 1).unwrap();
        store.record_opened(Path::new("/b"), 2).unwrap();
        assert_eq!(store.collapsed_folders(Path::new("/a")), ["local:feat"]);
        assert_eq!(paths(&store), [PathBuf::from("/b"), "/a".into()]);
        store
            .set_folder_collapsed(Path::new("/a"), "x", true)
            .unwrap();
        assert_eq!(paths(&store), [PathBuf::from("/b"), "/a".into()]);
    }

    #[test]
    fn version_2_example_file_is_read_without_folder_state_then_upgraded() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v2.json"),
        )
        .unwrap();
        assert_eq!(
            paths(&store),
            [PathBuf::from("/work/octogit"), "/work/other".into()]
        );
        assert!(store
            .collapsed_folders(Path::new("/work/octogit"))
            .is_empty());
        store
            .set_folder_collapsed(Path::new("/work/octogit"), "local:feat", true)
            .unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(REPOSITORIES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], REPOSITORIES_VERSION);
        assert_eq!(
            paths(&store),
            [PathBuf::from("/work/octogit"), "/work/other".into()]
        );
    }

    #[test]
    fn version_3_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v3.json"),
        )
        .unwrap();
        assert_eq!(
            store.collapsed_folders(Path::new("/work/octogit")),
            ["local:feat", "origin:feature/ui"]
        );
        assert!(store.collapsed_folders(Path::new("/work/other")).is_empty());
        assert_eq!(paths(&store).len(), 2);
    }

    #[test]
    fn graph_width_is_kept_for_its_repository_only_across_a_new_store() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        let (a, b) = (Path::new("/a"), Path::new("/b"));
        assert_eq!(Store::new(&data).graph_width(a), None);
        Store::new(&data).set_graph_width(a, Some(312)).unwrap();
        assert_eq!(Store::new(&data).graph_width(a), Some(312));
        assert_eq!(Store::new(&data).graph_width(b), None);
        Store::new(&data).set_graph_width(b, Some(96)).unwrap();
        Store::new(&data).set_graph_width(a, Some(400)).unwrap();
        assert_eq!(Store::new(&data).graph_width(a), Some(400));
        assert_eq!(Store::new(&data).graph_width(b), Some(96));
        Store::new(&data).set_graph_width(a, None).unwrap();
        assert_eq!(Store::new(&data).graph_width(a), None);
        assert_eq!(Store::new(&data).graph_width(b), Some(96));
    }

    #[test]
    fn graph_width_folder_states_and_recent_list_do_not_erase_each_other() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.set_graph_width(Path::new("/a"), Some(200)).unwrap();
        store
            .set_folder_collapsed(Path::new("/a"), "local:feat", true)
            .unwrap();
        store.record_opened(Path::new("/a"), 1).unwrap();
        assert_eq!(store.graph_width(Path::new("/a")), Some(200));
        assert_eq!(store.collapsed_folders(Path::new("/a")), ["local:feat"]);
        assert_eq!(paths(&store), [PathBuf::from("/a")]);
    }

    #[test]
    fn version_3_example_file_has_no_graph_width_then_is_upgraded_to_the_current_version() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v3.json"),
        )
        .unwrap();
        assert_eq!(store.graph_width(Path::new("/work/octogit")), None);
        store
            .set_graph_width(Path::new("/work/octogit"), Some(250))
            .unwrap();
        let json: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(tmp.0.join(REPOSITORIES_FILE)).unwrap())
                .unwrap();
        assert_eq!(json["version"], REPOSITORIES_VERSION);
        assert_eq!(json["graph_widths"]["/work/octogit"], 250);
        assert_eq!(
            store.collapsed_folders(Path::new("/work/octogit")),
            ["local:feat", "origin:feature/ui"]
        );
    }

    #[test]
    fn version_4_example_file_is_read() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v4.json"),
        )
        .unwrap();
        assert_eq!(store.graph_width(Path::new("/work/octogit")), Some(312));
        assert_eq!(store.graph_width(Path::new("/work/other")), None);
        assert_eq!(
            store.collapsed_folders(Path::new("/work/octogit")),
            ["local:feat", "origin:feature/ui"]
        );
        assert_eq!(paths(&store).len(), 2);
    }

    #[test]
    fn writes_nothing_outside_the_data_dir() {
        let tmp = TempDir::new();
        let data = tmp.0.join("data");
        fs::create_dir_all(tmp.0.join("neighbour")).unwrap();
        Store::new(&data).record_opened(Path::new("/a"), 1).unwrap();
        assert_eq!(
            names(&tmp.0),
            vec!["data".to_string(), "neighbour".to_string()]
        );
        assert!(names(&tmp.0.join("neighbour")).is_empty());
    }

    // --- S-116 : données trop récentes, copies `.bak`, relecture à format égal ---

    const TOO_NEW: [(&str, u32, &str); 4] = [
        (
            REPOSITORIES_FILE,
            REPOSITORIES_VERSION,
            r#"{"version": 99, "recent": [{"path": "/a", "last_opened": 1}], "future": true}"#,
        ),
        (
            PREFERENCES_FILE,
            PREFERENCES_VERSION,
            r#"{"version": 99, "hidden_columns": ["author"], "future": 1}"#,
        ),
        (
            PROFILES_FILE,
            PROFILES_VERSION,
            r#"{"version": 99, "profiles": [], "future": []}"#,
        ),
        (
            PALETTES_FILE,
            PALETTES_VERSION,
            r#"{"version": 99, "palettes": [], "future": []}"#,
        ),
    ];

    fn snapshot(dir: &Path) -> Vec<(String, Vec<u8>)> {
        names(dir)
            .into_iter()
            .map(|name| {
                let bytes = fs::read(dir.join(&name)).unwrap();
                (name, bytes)
            })
            .collect()
    }

    fn profile(id: &str) -> Profile {
        Profile {
            id: id.to_string(),
            name: "Pro".to_string(),
            color: 1,
            user_name: "Jean".to_string(),
            user_email: "jean@example.org".to_string(),
            sign_commits: false,
            ssh_key_path: "~/.ssh/id".to_string(),
            delete_worktree_branch: true,
            rules: Vec::new(),
        }
    }

    /// Chaque écriture publique de `Store` qui vise le fichier `name`.
    fn writes_to(store: &Store, name: &str) -> Vec<io::Result<()>> {
        match name {
            REPOSITORIES_FILE => vec![
                store.record_opened(Path::new("/x"), 1),
                store.remove_recent(Path::new("/x")),
                store.set_last_clone_parent(Path::new("/x")),
                store.relocate_repository(Path::new("/a"), Path::new("/b")),
            ],
            PREFERENCES_FILE => vec![
                store.set_hidden_columns(&["author".to_string()]),
                store.set_theme("dark"),
                store.set_palettes(palettes("kraken", "neon")),
                store.set_halo(false),
            ],
            PALETTES_FILE => vec![store.set_custom_palettes(&[palette("custom-1", "Ocean")])],
            _ => vec![store.set_profiles(&[profile("p")])],
        }
    }

    #[test]
    fn donnees_trop_recentes_ca_16_the_check_names_the_file_the_version_read_and_the_version_known()
    {
        for (name, known, content) in TOO_NEW {
            let tmp = TempDir::new();
            fs::write(tmp.0.join(name), content).unwrap();
            assert_eq!(
                Store::new(&tmp.0).check_compatibility(),
                Err(DataTooNew {
                    file: name,
                    found: 99,
                    known
                }),
                "{name}"
            );
        }
    }

    #[test]
    fn donnees_trop_recentes_ca_16_a_refused_write_changes_no_byte_and_adds_no_file() {
        for (name, known, content) in TOO_NEW {
            let tmp = TempDir::new();
            let store = Store::new(&tmp.0);
            fs::write(tmp.0.join(name), content).unwrap();
            for result in writes_to(&store, name) {
                let error = result.expect_err("write refused");
                assert_eq!(
                    DataTooNew::from_io(&error),
                    Some(&DataTooNew {
                        file: name,
                        found: 99,
                        known
                    }),
                    "{name}"
                );
            }
            assert_eq!(
                snapshot(&tmp.0),
                [(name.to_string(), content.as_bytes().to_vec())],
                "{name}"
            );
        }
    }

    #[test]
    fn donnees_trop_recentes_ca_16_one_newer_file_is_enough_and_names_that_file() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.set_profiles(&[profile("p")]).unwrap();
        fs::write(tmp.0.join(PREFERENCES_FILE), TOO_NEW[1].2).unwrap();
        assert_eq!(
            store.check_compatibility().unwrap_err().file,
            PREFERENCES_FILE
        );
    }

    #[test]
    fn donnees_trop_recentes_ca_16_current_older_absent_or_unreadable_files_are_no_error() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        assert_eq!(store.check_compatibility(), Ok(()));
        fs::write(tmp.0.join(REPOSITORIES_FILE), "{ not json").unwrap();
        fs::write(tmp.0.join(PREFERENCES_FILE), r#"{"hidden_columns": []}"#).unwrap();
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v1.json"),
        )
        .unwrap();
        assert_eq!(store.check_compatibility(), Ok(()));
        store.set_profiles(&[profile("p")]).unwrap();
        store.set_theme("dark").unwrap();
        store.record_opened(Path::new("/x"), 1).unwrap();
        assert_eq!(store.check_compatibility(), Ok(()));
    }

    fn json_of(dir: &Path, name: &str) -> serde_json::Value {
        serde_json::from_str(&fs::read_to_string(dir.join(name)).unwrap()).unwrap()
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_current_format_files_are_read_back_unchanged_after_a_write()
    {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        let profiles_before: serde_json::Value =
            serde_json::from_str(include_str!("../tests-data/profiles-v3.json")).unwrap();
        let repositories_before: serde_json::Value =
            serde_json::from_str(include_str!("../tests-data/repositories-v6.json")).unwrap();
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v3.json"),
        )
        .unwrap();
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v6.json"),
        )
        .unwrap();
        store.set_profiles(&store.profiles()).unwrap();
        store
            .set_last_clone_parent(Path::new("/Users/me/Dev/Pro"))
            .unwrap();
        assert_eq!(json_of(&tmp.0, PROFILES_FILE), profiles_before);
        assert_eq!(json_of(&tmp.0, REPOSITORIES_FILE), repositories_before);

        store.set_theme("light").unwrap();
        store.set_halo(false).unwrap();
        let preferences = json_of(&tmp.0, PREFERENCES_FILE);
        store.set_theme("light").unwrap();
        assert_eq!(json_of(&tmp.0, PREFERENCES_FILE), preferences);
        assert_eq!(preferences["version"], PREFERENCES_VERSION);
        assert_eq!(
            names(&tmp.0),
            [PREFERENCES_FILE, PROFILES_FILE, REPOSITORIES_FILE]
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_older_example_files_are_migrated_forward_without_losing_a_known_field(
    ) {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(
            tmp.0.join(PROFILES_FILE),
            include_str!("../tests-data/profiles-v1.json"),
        )
        .unwrap();
        let before = store.profiles();
        store.set_profiles(&before).unwrap();
        assert_eq!(store.profiles(), before);
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v5.json"),
        )
        .unwrap();
        let recent = store.recent_repositories();
        store.set_last_clone_parent(Path::new("/p")).unwrap();
        assert_eq!(store.recent_repositories(), recent);
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_a_migration_keeps_an_identical_copy_of_the_old_file() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        let old = include_str!("../tests-data/profiles-v1.json");
        fs::write(tmp.0.join(PROFILES_FILE), old).unwrap();
        store.set_profiles(&store.profiles()).unwrap();
        assert_eq!(
            fs::read(tmp.0.join("profiles.v1.bak")).unwrap(),
            old.as_bytes()
        );
        assert_eq!(json_of(&tmp.0, PROFILES_FILE)["version"], PROFILES_VERSION);

        let old = include_str!("../tests-data/repositories-v3.json");
        fs::write(tmp.0.join(REPOSITORIES_FILE), old).unwrap();
        store.remove_recent(Path::new("/none")).unwrap();
        assert_eq!(
            fs::read(tmp.0.join("repositories.v3.bak")).unwrap(),
            old.as_bytes()
        );
        let old = include_str!("../tests-data/preferences-v2.json");
        fs::write(tmp.0.join(PREFERENCES_FILE), old).unwrap();
        store.set_halo(true).unwrap();
        assert_eq!(
            fs::read(tmp.0.join("preferences.v2.bak")).unwrap(),
            old.as_bytes()
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_a_file_already_current_is_not_copied() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        store.set_profiles(&[profile("p")]).unwrap();
        store.set_profiles(&[profile("q")]).unwrap();
        store.set_theme("dark").unwrap();
        store.set_theme("light").unwrap();
        store.record_opened(Path::new("/a"), 1).unwrap();
        store.record_opened(Path::new("/b"), 2).unwrap();
        assert!(names(&tmp.0).iter().all(|n| !n.ends_with(".bak")));
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_only_the_four_newest_copies_are_kept_and_other_files_are_not_touched(
    ) {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        for n in 1..=4 {
            fs::write(
                tmp.0.join(format!("repositories.v{n}.bak")),
                format!("copy {n}"),
            )
            .unwrap();
        }
        fs::write(tmp.0.join("profiles.v1.bak"), "other").unwrap();
        fs::write(tmp.0.join("repositories.v1.json.bak"), "stranger").unwrap();
        fs::write(
            tmp.0.join(REPOSITORIES_FILE),
            include_str!("../tests-data/repositories-v5.json"),
        )
        .unwrap();
        store.record_opened(Path::new("/new"), 9).unwrap();
        assert_eq!(
            names(&tmp.0),
            [
                "profiles.v1.bak",
                "repositories.json",
                "repositories.v1.json.bak",
                "repositories.v2.bak",
                "repositories.v3.bak",
                "repositories.v4.bak",
                "repositories.v5.bak",
            ]
        );
        assert_eq!(
            fs::read(tmp.0.join("repositories.v2.bak")).unwrap(),
            b"copy 2"
        );
        assert_eq!(fs::read(tmp.0.join("profiles.v1.bak")).unwrap(), b"other");
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_an_existing_copy_is_replaced_by_the_state_being_migrated() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        fs::write(tmp.0.join("profiles.v1.bak"), "stale").unwrap();
        let old = include_str!("../tests-data/profiles-v1.json");
        fs::write(tmp.0.join(PROFILES_FILE), old).unwrap();
        store.set_profiles(&store.profiles()).unwrap();
        assert_eq!(
            fs::read(tmp.0.join("profiles.v1.bak")).unwrap(),
            old.as_bytes()
        );
    }

    #[test]
    fn distribuer_et_mettre_a_jour_ca_9_a_failed_copy_leaves_the_original_file_intact() {
        let tmp = TempDir::new();
        let store = Store::new(&tmp.0);
        let old = include_str!("../tests-data/profiles-v1.json");
        fs::write(tmp.0.join(PROFILES_FILE), old).unwrap();
        // Un dossier à la place de la copie : `fs::copy` échoue.
        fs::create_dir(tmp.0.join("profiles.v1.bak")).unwrap();
        assert!(store.set_profiles(&[profile("p")]).is_err());
        assert_eq!(fs::read(tmp.0.join(PROFILES_FILE)).unwrap(), old.as_bytes());
        assert!(!names(&tmp.0).iter().any(|n| n.ends_with(".tmp")));
    }
}
