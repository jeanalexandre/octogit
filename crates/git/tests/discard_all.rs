//! Discard all (`docs/specs/preparer-un-commit.md`, CA-38).

use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_git::discard_all;

struct Fixture(PathBuf);

impl Fixture {
    fn dir() -> PathBuf {
        use std::sync::atomic::{AtomicU32, Ordering};
        static N: AtomicU32 = AtomicU32::new(0);
        std::env::temp_dir().join(format!(
            "octogit-discard-all-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ))
    }

    /// Dépôt de `fixtures/discard-all.sh` : deux fichiers indexés, un non indexé, un non suivi, un ignoré.
    fn new() -> Self {
        let dir = Self::dir();
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/discard-all.sh");
        let status = Command::new("sh")
            .arg(script)
            .arg(dir.join("repo"))
            .status()
            .expect("fixture script runs");
        assert!(status.success());
        Fixture(dir.join("repo"))
    }

    /// Dépôt sans commit : `lib/new.txt` indexé, `loose.txt` non suivi.
    fn without_commit() -> Self {
        let repo = Self::dir().join("repo");
        std::fs::create_dir_all(repo.join("lib")).unwrap();
        let fx = Fixture(repo);
        fx.git(&["init", "-q", "-b", "main"]);
        std::fs::write(fx.0.join("lib/new.txt"), "new\n").unwrap();
        std::fs::write(fx.0.join("loose.txt"), "loose\n").unwrap();
        fx.git(&["add", "lib/new.txt"]);
        fx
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

#[test]
fn preparer_un_commit_ca_38_discard_all_restores_head_deletes_untracked_and_keeps_ignored() {
    let fx = Fixture::new();
    let head = fx.git(&["show", "HEAD:git/command.rs"]);
    assert!(!fx.git(&["status", "--porcelain"]).is_empty());
    let tree = discard_all(&fx.0).unwrap();
    assert!(tree.staged.is_empty() && tree.unstaged.is_empty());
    assert_eq!(fx.git(&["status", "--porcelain"]), "");
    assert_eq!(
        std::fs::read_to_string(fx.0.join("git/command.rs")).unwrap(),
        head
    );
    assert!(!std::fs::read_to_string(fx.0.join("git/other.rs"))
        .unwrap()
        .contains("O03"));
    assert!(!std::fs::read_to_string(fx.0.join("keep.txt"))
        .unwrap()
        .contains("K05"));
    assert!(!fx.0.join("lib/ProfileBadge.svelte").exists());
    assert_eq!(
        std::fs::read_to_string(fx.0.join("build.log")).unwrap(),
        "ignored\n"
    );
}

#[test]
fn preparer_un_commit_ca_38_discard_all_without_a_commit_deletes_the_indexed_and_untracked_files() {
    let fx = Fixture::without_commit();
    let tree = discard_all(&fx.0).unwrap();
    assert!(tree.staged.is_empty() && tree.unstaged.is_empty());
    assert!(!fx.0.join("lib/new.txt").exists());
    assert!(!fx.0.join("loose.txt").exists());
    assert_eq!(fx.git(&["status", "--porcelain"]), "");
}
