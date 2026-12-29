//! Checkout d'une branche locale ou d'une `origin/…` : binaire `git` en sous-processus (`git switch`, qui
//! refuse de détacher HEAD), sortie brute gardée. Aucun geste ne crée de commit ni ne pousse.

use std::fmt;
use std::path::Path;
use std::time::Duration;

use crate::fetch::{fetch_with, FetchError};
use crate::read_refs;
use crate::{worktree_using, RefKind};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum CheckoutError {
    /// Ni branche locale ni `origin/…` de ce nom (un tag, un stash ou un commit ne se checkoutent pas).
    NotABranch(String),
    /// La branche est la courante d'un autre worktree (son nom) : Git n'en admet qu'un. Rien n'a changé.
    InWorktree(String),
    Read(String),
    Spawn(String),
    /// Git a refusé (modifications écrasées…) ; `output` est sa sortie brute. Rien n'a changé.
    Failed {
        output: String,
    },
    TimedOut {
        output: String,
    },
}

impl fmt::Display for CheckoutError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            CheckoutError::NotABranch(name) => write!(f, "{name} is not a branch."),
            CheckoutError::InWorktree(name) => write!(f, "Checked out in worktree {name}."),
            CheckoutError::Read(message) => write!(f, "{message}"),
            CheckoutError::Spawn(message) => write!(f, "cannot run git: {message}"),
            CheckoutError::Failed { output } => write!(f, "git switch failed: {}", output.trim()),
            CheckoutError::TimedOut { .. } => write!(f, "git switch timed out"),
        }
    }
}

impl std::error::Error for CheckoutError {}

/// Étape que demande le checkout, avec ce qu'il faut pour l'exécuter.
enum Action {
    /// `git switch <branche>` : la locale existe et n'est pas déplacée.
    Switch(String),
    /// Crée `<branche>` sur la distante avec suivi, ou l'y remet si elle existe sur un autre commit.
    Track { branch: String, remote_ref: String },
}

/// Refuse une branche locale occupée par un autre worktree : d'anciennes versions de Git la déplaceraient sous lui par `switch -C`.
fn ensure_free(path: &Path, branch: &str) -> Result<(), CheckoutError> {
    match worktree_using(path, branch) {
        Ok(Some(name)) => Err(CheckoutError::InWorktree(name)),
        Ok(None) => Ok(()),
        Err(e) => Err(CheckoutError::Read(e.to_string())),
    }
}

fn resolve(path: &Path, name: &str) -> Result<Action, CheckoutError> {
    let refs = read_refs(path).map_err(|e| CheckoutError::Read(e.to_string()))?;
    let find =
        |kind: RefKind, wanted: &str| refs.iter().find(|r| r.kind == kind && r.name == wanted);
    if find(RefKind::Branch, name).is_some() {
        ensure_free(path, name)?;
        return Ok(Action::Switch(name.to_string()));
    }
    let Some(remote) = find(RefKind::Remote, name) else {
        return Err(CheckoutError::NotABranch(name.to_string()));
    };
    let Some((_, branch)) = name.split_once('/') else {
        return Err(CheckoutError::NotABranch(name.to_string()));
    };
    ensure_free(path, branch)?;
    match find(RefKind::Branch, branch) {
        Some(local) if local.target == remote.target => Ok(Action::Switch(branch.to_string())),
        _ => Ok(Action::Track {
            branch: branch.to_string(),
            remote_ref: name.to_string(),
        }),
    }
}

fn git(path: &Path, timeout: Duration, args: &[&str]) -> Result<String, CheckoutError> {
    fetch_with(path, timeout, args).map_err(|e| match e {
        FetchError::Spawn(message) => CheckoutError::Spawn(message),
        FetchError::Failed { output } => CheckoutError::Failed { output },
        FetchError::TimedOut { output } => CheckoutError::TimedOut { output },
    })
}

/// Fait le checkout de `name` (nom court d'une branche locale ou d'une `origin/…`) sur une branche, jamais en HEAD
/// détachée : `git switch` des modifications compatibles (elles gardent leur indexation), refus sans rien toucher
/// sinon. Une branche locale n'est jamais déplacée. Une branche occupée par un autre worktree, ou une `origin/…` dont la
/// locale l'est, est refusée (`InWorktree`). Une `origin/…` sans locale crée la locale sur le même commit,
/// avec suivi ; une locale de même nom sur un autre commit (en retard, en avance ou divergente, courante ou non) y est
/// remise, avec suivi, sans confirmation : ses commits absents de la distante ne restent que dans le reflog. Rend
/// la sortie brute de `git`.
pub fn checkout(path: &Path, name: &str, timeout: Duration) -> Result<String, CheckoutError> {
    let action = resolve(path, name)?;
    // `git switch` réécrit l'arbre avant l'index : la surveillance ne publie rien d'ici à sa fin.
    let _write = crate::working_tree::OctogitWrite::start(path);
    match action {
        Action::Switch(branch) => git(path, timeout, &["switch", "--no-guess", &branch]),
        // `-C` : création, ou remise sur la distante ; `git switch` vérifie l'arbre de travail avant de déplacer
        // la branche, donc un refus ne déplace rien, y compris sur la branche courante.
        Action::Track { branch, remote_ref } => git(
            path,
            timeout,
            &[
                "switch",
                "--track",
                "-C",
                &branch,
                &format!("refs/remotes/{remote_ref}"),
            ],
        ),
    }
}
