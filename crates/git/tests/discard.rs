//! Discard this file sur le groupe Staged (`docs/specs/preparer-un-commit.md`, CA-39 et CA-42).

use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_git::discard_file;

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        let dir = Self::dir();
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/discard.sh");
        let status = Command::new("sh")
            .arg(script)
            .arg(dir.join("repo"))
            .status()
            .expect("fixture script runs");
        assert!(status.success());
        Fixture(dir.join("repo"))
    }

    /// Dépôt sans commit : `new.txt` indexé, `loose.txt` non suivi.
    fn without_commit() -> Self {
        let dir = Self::dir();
        let repo = dir.join("repo");
        std::fs::create_dir_all(&repo).unwrap();
        let fx = Fixture(repo);
        fx.git(&["init", "-q", "-b", "main"]);
        std::fs::create_dir_all(fx.0.join("lib")).unwrap();
        std::fs::write(fx.0.join("lib/new.txt"), "new\n").unwrap();
        std::fs::write(fx.0.join("loose.txt"), "loose\n").unwrap();
        fx.git(&["add", "lib/new.txt"]);
        fx
    }

    fn dir() -> PathBuf {
        use std::sync::atomic::{AtomicU32, Ordering};
        static N: AtomicU32 = AtomicU32::new(0);
        std::env::temp_dir().join(format!(
            "octogit-discard-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ))
    }

    fn git(&self, args: &[&str]) -> String {
        let out = Command::new("git")
            .arg("-C")
            .arg(&self.0)
            .args(args)
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .output()
            .unwrap();
        assert!(out.status.success(), "git {args:?}: {out:?}");
        String::from_utf8_lossy(&out.stdout).into_owned()
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(self.0.parent().unwrap());
    }
}

fn paths(files: &[octogit_git::FileChange]) -> Vec<&str> {
    files.iter().map(|f| f.path.as_str()).collect()
}

#[test]
fn preparer_un_commit_ca_39_discard_staged_returns_a_modified_file_to_head() {
    let fx = Fixture::new();
    let tree = discard_file(&fx.0, "git/command.rs", true).unwrap();
    let head = fx.git(&["show", "HEAD:git/command.rs"]);
    assert_eq!(
        std::fs::read_to_string(fx.0.join("git/command.rs")).unwrap(),
        head
    );
    assert!(fx.git(&["diff", "--", "git/command.rs"]).is_empty());
    assert!(fx
        .git(&["diff", "--cached", "--", "git/command.rs"])
        .is_empty());
    assert!(!paths(&tree.staged).contains(&"git/command.rs"));
    assert!(!paths(&tree.unstaged).contains(&"git/command.rs"));
    // Les autres fichiers sont inchangés.
    assert!(paths(&tree.staged).contains(&"lib/Toast.svelte"));
    assert!(paths(&tree.unstaged).contains(&"keep.txt"));
    assert!(paths(&tree.unstaged).contains(&"lib/ProfileBadge.svelte"));
    assert!(std::fs::read_to_string(fx.0.join("keep.txt"))
        .unwrap()
        .contains("K05 edited"));
}

#[test]
fn preparer_un_commit_ca_39_discard_staged_deletes_an_added_file() {
    let fx = Fixture::new();
    let tree = discard_file(&fx.0, "lib/Toast.svelte", true).unwrap();
    assert!(!fx.0.join("lib/Toast.svelte").exists());
    assert!(!paths(&tree.staged).contains(&"lib/Toast.svelte"));
    assert!(!paths(&tree.unstaged).contains(&"lib/Toast.svelte"));
    assert!(fx
        .git(&["status", "--porcelain", "--", "lib/Toast.svelte"])
        .is_empty());
}

#[test]
fn preparer_un_commit_ca_39_discard_staged_in_a_repository_without_commit() {
    let fx = Fixture::without_commit();
    let tree = discard_file(&fx.0, "lib/new.txt", true).unwrap();
    assert!(!fx.0.join("lib/new.txt").exists());
    assert!(tree.staged.is_empty());
    assert!(paths(&tree.unstaged).contains(&"loose.txt"));
    assert!(fx.0.join("loose.txt").exists());
}

#[test]
fn preparer_un_commit_ca_42_discard_staged_undoes_a_rename_on_both_paths() {
    let fx = Fixture::new();
    let tree = discard_file(&fx.0, "src/b.ts", true).unwrap();
    assert!(!fx.0.join("src/b.ts").exists());
    assert_eq!(
        std::fs::read_to_string(fx.0.join("src/a.ts")).unwrap(),
        fx.git(&["show", "HEAD:src/a.ts"])
    );
    let status = fx.git(&["status", "--porcelain"]);
    assert!(!status.contains("src/"), "{status}");
    for list in [&tree.staged, &tree.unstaged] {
        assert!(paths(list).iter().all(|p| !p.starts_with("src/")));
    }
    assert!(paths(&tree.staged).contains(&"git/command.rs"));
}

#[test]
fn preparer_un_commit_ca_42_discard_staged_restores_a_deleted_file() {
    let fx = Fixture::new();
    assert!(!fx.0.join("gone.txt").exists());
    let tree = discard_file(&fx.0, "gone.txt", true).unwrap();
    assert_eq!(
        std::fs::read_to_string(fx.0.join("gone.txt")).unwrap(),
        fx.git(&["show", "HEAD:gone.txt"])
    );
    assert!(!paths(&tree.staged).contains(&"gone.txt"));
    assert!(!paths(&tree.unstaged).contains(&"gone.txt"));
}

#[test]
fn preparer_un_commit_ca_39_discard_staged_refuses_a_path_outside_the_repository() {
    let fx = Fixture::new();
    assert!(discard_file(&fx.0, "../outside.txt", true).is_err());
    assert!(discard_file(&fx.0, "/etc/hosts", true).is_err());
}
