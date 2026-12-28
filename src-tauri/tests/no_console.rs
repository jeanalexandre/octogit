//! Sous Windows, aucun processus lancé par l'application n'ouvre de console : tout lancement passe par
//! `process::command` de son crate, qui pose `CREATE_NO_WINDOW`. Ce test lit les sources (il tourne sous
//! Linux) : un `Command::new(` écrit ailleurs, hors des modules de tests, le fait échouer.

use std::fs;
use std::path::{Path, PathBuf};

fn rust_files(dir: &Path, out: &mut Vec<PathBuf>) {
    for entry in fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            rust_files(&path, out);
        } else if path.extension().is_some_and(|e| e == "rs") {
            out.push(path);
        }
    }
}

/// Code livré du fichier : ce qui précède le module de tests de fin de fichier.
fn production(source: &str) -> &str {
    source.split("\n#[cfg(test)]\nmod ").next().unwrap()
}

#[test]
fn every_process_launch_goes_through_the_no_window_helper() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let mut files = Vec::new();
    rust_files(&root.join("src-tauri/src"), &mut files);
    for entry in fs::read_dir(root.join("crates")).unwrap() {
        let src = entry.unwrap().path().join("src");
        if src.is_dir() {
            rust_files(&src, &mut files);
        }
    }
    let mut helpers = 0;
    let mut offenders = Vec::new();
    for file in &files {
        let source = fs::read_to_string(file).unwrap();
        let code = production(&source);
        if file.file_name().is_some_and(|n| n == "process.rs") {
            helpers += 1;
            assert!(
                code.contains("creation_flags(CREATE_NO_WINDOW)"),
                "{} must set CREATE_NO_WINDOW",
                file.display()
            );
            continue;
        }
        for (index, line) in code.lines().enumerate() {
            if line.contains("Command::new(") {
                offenders.push(format!("{}:{}", file.display(), index + 1));
            }
        }
    }
    assert!(helpers > 0, "no process.rs helper found");
    assert!(
        offenders.is_empty(),
        "process launched without the no-window helper:\n{}",
        offenders.join("\n")
    );
}
