//! Signature SSH sans agent (`docs/specs/proteger-l-identite.md` CA-3, CA-24 ; `docs/specs/configurer-les-profils.md`) :
//! les valeurs qu'Octogit écrit dans le `.git/config` local suffisent à signer avec la clé du profil, que la clé
//! soit dans `ssh-agent` ou non. Une vraie clé ed25519 sans passphrase est générée ; `SSH_AUTH_SOCK` est retiré.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_app::attach::{badge_of, current_mismatch, overwrite_identity};
use octogit_app::fetch::{fix_commit_identity, FixCommitIdentityView};
use octogit_app::open::open_repository_in;
use octogit_app::working_tree::commit_checked;
use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

const WORK: (&str, &str) = ("Jag Work", "jag@work.fr");
const PERSO: (&str, &str) = ("Jag Perso", "jag@perso.fr");

struct Sandbox {
    root: PathBuf,
    home: PathBuf,
    store: Store,
}

impl Sandbox {
    /// Clé `~/.ssh/id_work` sans passphrase, jamais chargée dans un agent ; aucun agent joignable.
    fn new(name: &str) -> Self {
        std::env::remove_var("SSH_AUTH_SOCK");
        let root =
            std::env::temp_dir().join(format!("octogit-signing-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let home = root.join("home");
        fs::create_dir_all(home.join(".ssh")).unwrap();
        assert!(Command::new("ssh-keygen")
            .args(["-q", "-t", "ed25519", "-N", "", "-C", "work", "-f"])
            .arg(home.join(".ssh/id_work"))
            .status()
            .unwrap()
            .success());
        let store = Store::new(root.join("data"));
        store
            .set_profiles(&[
                Profile {
                    id: "work".into(),
                    name: "Work".into(),
                    color: 0,
                    user_name: WORK.0.into(),
                    user_email: WORK.1.into(),
                    sign_commits: true,
                    ssh_key_path: "~/.ssh/id_work".into(),
                    delete_worktree_branch: true,
                    rules: vec![MatchingRule {
                        kind: RuleKind::Path,
                        pattern: "~/Dev/work/**".into(),
                    }],
                },
                Profile {
                    id: "perso".into(),
                    name: "Perso".into(),
                    color: 1,
                    user_name: PERSO.0.into(),
                    user_email: PERSO.1.into(),
                    sign_commits: false,
                    ssh_key_path: "~/.ssh/id_perso".into(),
                    delete_worktree_branch: true,
                    rules: vec![],
                },
            ])
            .unwrap();
        Sandbox { root, home, store }
    }

    /// Dépôt `published` de `push.sh` sous `~/Dev/work/app`, rattaché à Work : ouvert, puis identité de Work
    /// écrite par Octogit (Overwrite), sans autre réglage.
    fn work_repo(&self) -> PathBuf {
        let path = self.home.join("Dev/work/app");
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/push.sh");
        assert!(Command::new("sh")
            .arg(script)
            .arg(&path)
            .arg("published")
            .status()
            .unwrap()
            .success());
        open_repository_in(&self.store, &path, 1, &self.home).unwrap();
        overwrite_identity(&self.store, &path, &self.home).unwrap();
        path
    }

    /// `git verify-commit` avec la seule clé publique de Work comme signataire autorisé.
    fn signed_by_work_key(&self, repo: &Path, rev: &str) -> bool {
        let signers = self.root.join("allowed_signers");
        let public = fs::read_to_string(self.home.join(".ssh/id_work.pub")).unwrap();
        fs::write(&signers, format!("{} {}", WORK.1, public)).unwrap();
        Command::new("git")
            .arg("-C")
            .arg(repo)
            .arg("-c")
            .arg(format!("gpg.ssh.allowedSignersFile={}", signers.display()))
            .args(["verify-commit", rev])
            .env("GIT_CONFIG_GLOBAL", "/dev/null")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .output()
            .unwrap()
            .status
            .success()
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn git(repo: &Path, args: &[&str]) -> String {
    let out = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .output()
        .unwrap();
    String::from_utf8_lossy(&out.stdout).trim().to_string()
}

fn stage(repo: &Path, name: &str) {
    fs::write(repo.join(name), "x\n").unwrap();
    git(repo, &["add", name]);
}

#[test]
fn a_commit_is_signed_with_the_profile_key_without_ssh_agent() {
    let sb = Sandbox::new("commit");
    let repo = sb.work_repo();
    stage(&repo, "signed.txt");
    let head = git(&repo, &["rev-parse", "HEAD"]);

    commit_checked(&sb.store, &sb.home, &repo, "feat: signed", "", false).unwrap();

    assert_ne!(git(&repo, &["rev-parse", "HEAD"]), head);
    assert!(sb.signed_by_work_key(&repo, "HEAD"));
}

#[test]
fn fix_commit_identity_rewrites_and_signs_without_ssh_agent() {
    let sb = Sandbox::new("fix");
    let repo = sb.work_repo();
    let status = Command::new("git")
        .arg("-C")
        .arg(&repo)
        .args([
            "-c",
            "commit.gpgsign=false",
            "commit",
            "-q",
            "--allow-empty",
            "-m",
            "Perso by mistake",
        ])
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_AUTHOR_NAME", PERSO.0)
        .env("GIT_AUTHOR_EMAIL", PERSO.1)
        .env("GIT_COMMITTER_NAME", PERSO.0)
        .env("GIT_COMMITTER_EMAIL", PERSO.1)
        .status()
        .unwrap();
    assert!(status.success());

    let view = fix_commit_identity(&sb.store, &sb.home, &repo).unwrap();

    assert!(matches!(view, FixCommitIdentityView::Fixed { .. }));
    assert_eq!(
        git(&repo, &["log", "-1", "--format=%an|%ae ; %cn|%ce"]),
        "Jag Work|jag@work.fr ; Jag Work|jag@work.fr"
    );
    assert!(sb.signed_by_work_key(&repo, "HEAD"));
}

#[test]
fn the_former_public_key_value_is_updated_without_dialog_and_commit_is_not_blocked() {
    let sb = Sandbox::new("former");
    let repo = sb.work_repo();
    // Valeur qu'écrivait Octogit avant : le contenu de la clé publique.
    let line = fs::read_to_string(sb.home.join(".ssh/id_work.pub")).unwrap();
    let line = line.trim();
    git(&repo, &["config", "--local", "user.signingkey", line]);

    let badge = badge_of(&sb.store, &repo, &sb.home).unwrap();
    assert!(badge.conform, "Recent shows no mismatch");
    assert!(current_mismatch(&sb.store, &repo, &sb.home).is_none());
    let view = open_repository_in(&sb.store, &repo, 2, &sb.home).unwrap();
    assert!(view.mismatch.is_none(), "no IdentityMismatch");
    assert_ne!(git(&repo, &["config", "--local", "user.signingkey"]), line);

    stage(&repo, "after.txt");
    commit_checked(&sb.store, &sb.home, &repo, "feat: signed", "", false).unwrap();
    assert!(sb.signed_by_work_key(&repo, "HEAD"));
}

#[test]
fn the_former_value_does_not_block_a_commit_made_before_reopening() {
    let sb = Sandbox::new("former-commit");
    let repo = sb.work_repo();
    let line = fs::read_to_string(sb.home.join(".ssh/id_work.pub")).unwrap();
    git(
        &repo,
        &["config", "--local", "user.signingkey", line.trim()],
    );
    stage(&repo, "before.txt");

    commit_checked(&sb.store, &sb.home, &repo, "feat: signed", "", false).unwrap();

    assert!(sb.signed_by_work_key(&repo, "HEAD"));
}
