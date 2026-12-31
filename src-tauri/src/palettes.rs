//! Palettes personnelles vues par l'interface. Aucune dépendance au runtime Tauri. Les contrastes, le côté sombre ou
//! clair et la liste des tokens sont ceux de `src/lib/palette.ts` : seuls les noms réservés en sont recopiés ici.

use octogit_store::{CustomPalette, Store};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::BTreeMap;
use std::path::Path;

/// Palette personnelle : une couleur `#rrggbb` par token. `id` vide : palette pas encore créée.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct CustomPaletteView {
    pub id: String,
    pub name: String,
    pub colors: BTreeMap<String, String>,
}

impl From<CustomPalette> for CustomPaletteView {
    fn from(p: CustomPalette) -> Self {
        CustomPaletteView {
            id: p.id,
            name: p.name,
            colors: p.colors,
        }
    }
}

/// Noms des palettes livrées et de leurs entrées dans l'éditeur (`BUILT_IN` de `src/lib/palette.ts`), qu'une palette
/// personnelle ne prend pas.
const RESERVED: [&str; 6] = [
    "neon",
    "kraken",
    "neon dark",
    "neon light",
    "kraken dark",
    "kraken light",
];

/// Palettes personnelles ; un fichier illisible n'en donne aucune.
pub fn list(store: &Store) -> Vec<CustomPaletteView> {
    let palettes = store.custom_palettes().unwrap_or_default();
    palettes.into_iter().map(Into::into).collect()
}

fn is_hex_color(color: &str) -> bool {
    color.len() == 7
        && color.starts_with('#')
        && color[1..].bytes().all(|byte| byte.is_ascii_hexdigit())
}

fn not_saved(error: std::io::Error) -> String {
    format!("Palettes could not be saved: {error}")
}

/// Crée (`id` vide) ou met à jour une palette.
pub fn save(store: &Store, view: CustomPaletteView) -> Result<CustomPaletteView, String> {
    let mut palettes = store.custom_palettes().map_err(not_saved)?;
    let mut palette = CustomPalette {
        id: view.id,
        name: view.name.trim().to_string(),
        colors: view.colors,
    };
    let name = palette.name.to_lowercase();
    if name.is_empty() {
        return Err("A palette needs a name.".into());
    }
    if RESERVED.contains(&name.as_str())
        || palettes
            .iter()
            .any(|p| p.id != palette.id && p.name.to_lowercase() == name)
    {
        return Err(format!(
            "A palette named “{}” already exists.",
            palette.name
        ));
    }
    if !palette.colors.values().all(|color| is_hex_color(color)) {
        return Err("A palette color must be written #rrggbb.".into());
    }
    if palette.id.is_empty() {
        let highest = palettes
            .iter()
            .filter_map(|p| p.id.strip_prefix("custom-")?.parse::<u64>().ok())
            .max()
            .unwrap_or(0);
        palette.id = format!("custom-{}", highest + 1);
        palettes.push(palette.clone());
    } else {
        let Some(slot) = palettes.iter_mut().find(|p| p.id == palette.id) else {
            return Err("This palette no longer exists.".into());
        };
        *slot = palette.clone();
    }
    store.set_custom_palettes(&palettes).map_err(not_saved)?;
    Ok(palette.into())
}

/// Supprime une palette.
pub fn delete(store: &Store, id: &str) -> Result<(), String> {
    let mut palettes = store.custom_palettes().map_err(not_saved)?;
    palettes.retain(|p| p.id != id);
    store.set_custom_palettes(&palettes).map_err(not_saved)
}

/// Taille maximale d'un fichier de palette, en octets : bien au-delà d'une palette, qui en fait moins de 2 000.
const MAX_FILE_SIZE: u64 = 1_000_000;

/// Écrit le fichier d'une palette exportée. Son contenu est celui de `src/lib/paletteFile.ts`.
pub fn write_file(path: &Path, text: &str) -> Result<(), String> {
    std::fs::write(path, text).map_err(|e| format!("The palette could not be exported: {e}"))
}

/// Texte d'un fichier à importer, jugé ensuite par `src/lib/paletteFile.ts`. Trop gros, il n'est pas lu.
pub fn read_file(path: &Path) -> Result<String, String> {
    let unreadable = |e: std::io::Error| format!("This file could not be read: {e}");
    if std::fs::metadata(path).map_err(unreadable)?.len() > MAX_FILE_SIZE {
        return Err("This file is larger than 1 MB.".into());
    }
    std::fs::read_to_string(path).map_err(unreadable)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store(name: &str) -> (Store, std::path::PathBuf) {
        let dir = std::env::temp_dir().join(format!(
            "octogit-palettes-test-{}-{name}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&dir);
        (Store::new(dir.join("data")), dir)
    }

    fn view(id: &str, name: &str, surface: &str) -> CustomPaletteView {
        CustomPaletteView {
            id: id.into(),
            name: name.into(),
            colors: BTreeMap::from([("surface".into(), surface.into())]),
        }
    }

    #[test]
    fn personnaliser_les_palettes_ca_10_a_palette_is_created_updated_deleted_and_found_again() {
        let (store, dir) = store("lifecycle");
        assert!(list(&store).is_empty());
        let ocean = save(&store, view("", " Ocean ", "#101418")).unwrap();
        assert_eq!(ocean, view("custom-1", "Ocean", "#101418"));
        let sand = save(&store, view("", "Sand", "#faf4e8")).unwrap();
        assert_eq!(sand.id, "custom-2");
        let renamed = save(&store, view("custom-1", "OCEAN", "#000000")).unwrap();
        assert_eq!(list(&Store::new(store.dir())), [renamed, sand.clone()]);
        delete(&store, "custom-1").unwrap();
        assert_eq!(list(&Store::new(store.dir())), [sand]);
        assert!(save(&store, view("custom-1", "Ocean", "#000000")).is_err());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn personnaliser_les_palettes_ca_5_an_empty_or_taken_name_or_an_invalid_color_is_refused() {
        let (store, dir) = store("refused");
        save(&store, view("", "Été", "#101418")).unwrap();
        for refused in [
            view("", "  ", "#101418"),
            view("", "éTÉ", "#101418"),
            view("", "neon", "#101418"),
            view("", "KRAKEN", "#101418"),
            view("", "Neon dark", "#101418"),
            view("", "NEON LIGHT", "#101418"),
            view("", "kraken dark", "#101418"),
            view("", "Kraken light", "#101418"),
            view("", "Sand", "#10141"),
            view("", "Sand", "red"),
            view("", "Sand", "#10141g"),
            view("", "Sand", "#1014180"),
        ] {
            assert!(save(&store, refused.clone()).is_err(), "{refused:?}");
        }
        assert_eq!(list(&store).len(), 1);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn personnaliser_les_palettes_ca_12_an_exported_file_is_written_where_chosen_and_a_failure_is_told(
    ) {
        let (_, dir) = store("export");
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("Ocean.json");
        write_file(&file, "{}\n").unwrap();
        assert_eq!(read_file(&file).unwrap(), "{}\n");
        let error = write_file(&dir.join("missing").join("Ocean.json"), "{}").unwrap_err();
        assert!(error.starts_with("The palette could not be exported: "));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn personnaliser_les_palettes_ca_17_an_unreadable_or_too_large_file_is_refused() {
        let (_, dir) = store("import");
        std::fs::create_dir_all(&dir).unwrap();
        let file = dir.join("Ocean.json");
        let unreadable = "This file could not be read: ";
        assert!(read_file(&file).unwrap_err().starts_with(unreadable));
        std::fs::write(&file, "a".repeat(1_000_000)).unwrap();
        assert_eq!(read_file(&file).unwrap().len(), 1_000_000);
        // Pas de l'UTF-8 : lu, il donnerait l'autre erreur.
        std::fs::write(&file, vec![0xff; 1_000_001]).unwrap();
        assert_eq!(
            read_file(&file).unwrap_err(),
            "This file is larger than 1 MB."
        );
        std::fs::write(&file, [0xff]).unwrap();
        assert!(read_file(&file).unwrap_err().starts_with(unreadable));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn personnaliser_les_palettes_ca_10_an_unreadable_file_gives_no_palette_and_is_never_overwritten(
    ) {
        let (store, dir) = store("unreadable");
        std::fs::create_dir_all(store.dir()).unwrap();
        let file = store.dir().join(octogit_store::PALETTES_FILE);
        std::fs::write(&file, "{ not json").unwrap();
        assert!(list(&store).is_empty());
        let error = save(&store, view("", "Ocean", "#101418")).unwrap_err();
        assert!(error.starts_with("Palettes could not be saved: "));
        assert!(delete(&store, "custom-1").is_err());
        assert_eq!(std::fs::read_to_string(&file).unwrap(), "{ not json");
        let _ = std::fs::remove_dir_all(dir);
    }
}
