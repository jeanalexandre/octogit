//! S-116 : contrôle des données au lancement (`distribuer-et-mettre-a-jour` CA-16).

use std::fs;

use octogit_app::data_check::{check, DataVersionErrorView};
use octogit_store::Store;

fn data_dir(name: &str) -> std::path::PathBuf {
    let dir =
        std::env::temp_dir().join(format!("octogit-data-check-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn distribuer_et_mettre_a_jour_ca_16_current_data_give_nothing() {
    let dir = data_dir("current");
    let store = Store::new(&dir);
    assert_eq!(check(&store, "1.3.0"), None);
    store.set_theme("dark").unwrap();
    assert_eq!(check(&store, "1.3.0"), None);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn distribuer_et_mettre_a_jour_ca_16_a_newer_file_gives_the_error_with_the_installed_version_and_writes_nothing(
) {
    let dir = data_dir("newer");
    let content = r#"{"version": 99, "profiles": []}"#;
    fs::write(dir.join("profiles.json"), content).unwrap();
    let error = check(&Store::new(&dir), "1.3.0");
    assert_eq!(
        error,
        Some(DataVersionErrorView {
            installed_version: "1.3.0".to_string(),
            file: "profiles.json".to_string(),
            data_format: 99,
            known_format: octogit_store::PROFILES_VERSION,
        })
    );
    assert_eq!(
        fs::read(dir.join("profiles.json")).unwrap(),
        content.as_bytes()
    );
    assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
    let _ = fs::remove_dir_all(&dir);
}
