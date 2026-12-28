//! Détection des renommages d'un commit ou de l'index, par le binaire `git` (`-M`, seuil de similarité
//! par défaut de Git : 50 %). Lecture seule : aucun verrou optionnel, l'index n'est pas réécrit.

use std::path::Path;
use std::process::{Command, Stdio};

use crate::{ChangeStatus, FileChange, GitError};

/// Un renommage : (ancien chemin, nouveau chemin).
pub(crate) type Rename = (String, String);

/// Renommages du commit `id` par rapport à son premier parent. Un commit racine n'en a pas.
pub(crate) fn commit_renames(path: &Path, id: &str) -> Result<Vec<Rename>, GitError> {
    let parent = format!("{id}^1");
    if !git_succeeds(path, &["rev-parse", "--verify", "--quiet", &parent]) {
        return Ok(Vec::new());
    }
    name_status(
        path,
        &["diff-tree", "-r", "-M", "--name-status", "-z", &parent, id],
    )
}

/// Renommages indexés : l'index contre `HEAD`. Un dépôt sans commit n'en a pas.
pub(crate) fn staged_renames(path: &Path) -> Result<Vec<Rename>, GitError> {
    if !git_succeeds(path, &["rev-parse", "--verify", "--quiet", "HEAD"]) {
        return Ok(Vec::new());
    }
    name_status(
        path,
        &[
            "diff-index",
            "--cached",
            "-M",
            "--name-status",
            "-z",
            "HEAD",
        ],
    )
}

/// Ancien chemin de `file` s'il est le nouveau chemin d'un renommage de `renames`.
pub(crate) fn old_path_of(renames: &[Rename], file: &str) -> Option<String> {
    renames
        .iter()
        .find(|(_, new)| new == file)
        .map(|(old, _)| old.clone())
}

/// Fusionne chaque suppression et l'ajout qui lui répond en une seule entrée `Renamed`, sous le nouveau chemin.
pub(crate) fn apply_renames(files: &mut Vec<FileChange>, renames: &[Rename]) {
    for (old, new) in renames {
        let deleted = files
            .iter()
            .position(|f| f.path == *old && f.status == ChangeStatus::Deleted);
        let added = files
            .iter()
            .position(|f| f.path == *new && f.status == ChangeStatus::Added);
        if let (Some(d), Some(a)) = (deleted, added) {
            files[a].status = ChangeStatus::Renamed;
            files[a].old_path = Some(old.clone());
            files.remove(d);
        }
    }
}

fn base(path: &Path) -> Command {
    let mut command = crate::process::command("git");
    command
        .arg("--no-optional-locks")
        .arg("-C")
        .arg(path)
        .env("GIT_TERMINAL_PROMPT", "0")
        .stdin(Stdio::null());
    command
}

fn git_succeeds(path: &Path, args: &[&str]) -> bool {
    base(path)
        .args(args)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

fn name_status(path: &Path, args: &[&str]) -> Result<Vec<Rename>, GitError> {
    let output = base(path)
        .args(args)
        .output()
        .map_err(|e| GitError::Read(format!("cannot run git: {e}")))?;
    if !output.status.success() {
        return Err(GitError::Read(
            String::from_utf8_lossy(&output.stderr).trim().to_string(),
        ));
    }
    let mut fields = output
        .stdout
        .split(|&b| b == 0)
        .map(|f| String::from_utf8_lossy(f).into_owned());
    let mut renames = Vec::new();
    while let Some(status) = fields.next() {
        if status.is_empty() {
            continue;
        }
        let first = fields.next().unwrap_or_default();
        if status.starts_with('R') || status.starts_with('C') {
            let second = fields.next().unwrap_or_default();
            if status.starts_with('R') {
                renames.push((first, second));
            }
        }
    }
    Ok(renames)
}
