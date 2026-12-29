//! Signature SSH par l'agent : une clé à passphrase chargée dans `ssh-agent` signe toujours avec les valeurs
//! qu'Octogit écrit dans le `.git/config` local. Fichier à part : `SSH_AUTH_SOCK` y est posé pour tout le processus.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_app::attach::overwrite_identity;
use octogit_app::open::open_repository_in;
use octogit_app::working_tree::commit_checked;
use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

/// Agent lancé pour le test, arrêté à la fin.
struct Agent(String);

impl Drop for Agent {
    fn drop(&mut self) {
        let _ = Command::new("kill").arg(&self.0).status();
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

#[cfg(unix)]
#[test]
fn a_passphrase_key_loaded_in_the_agent_still_signs() {
    use std::os::unix::fs::PermissionsExt;

    // Chemin court : la socket de l'agent ne tolère pas un chemin long (macOS).
    let root = PathBuf::from(format!("/tmp/og-agent-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    let home = root.join("home");
    fs::create_dir_all(home.join(".ssh")).unwrap();
    let key = home.join(".ssh/id_work");
    assert!(Command::new("ssh-keygen")
        .args(["-q", "-t", "ed25519", "-N", "secret", "-C", "work", "-f"])
        .arg(&key)
        .status()
        .unwrap()
        .success());

    let socket = root.join("agent.sock");
    let out = Command::new("ssh-agent")
        .arg("-a")
        .arg(&socket)
        .arg("-s")
        .output()
        .unwrap();
    assert!(out.status.success());
    let text = String::from_utf8_lossy(&out.stdout);
    let pid = text
        .split("SSH_AGENT_PID=")
        .nth(1)
        .and_then(|rest| rest.split(';').next())
        .unwrap()
        .to_string();
    let _agent = Agent(pid);
    let askpass = root.join("askpass");
    fs::write(&askpass, "#!/bin/sh\necho secret\n").unwrap();
    fs::set_permissions(&askpass, fs::Permissions::from_mode(0o700)).unwrap();
    assert!(Command::new("ssh-add")
        .arg(&key)
        .env("SSH_AUTH_SOCK", &socket)
        .env("SSH_ASKPASS", &askpass)
        .env("SSH_ASKPASS_REQUIRE", "force")
        .env("DISPLAY", ":0")
        .stdin(std::process::Stdio::null())
        .output()
        .unwrap()
        .status
        .success());
    std::env::set_var("SSH_AUTH_SOCK", &socket);

    let store = Store::new(root.join("data"));
    store
        .set_profiles(&[Profile {
            id: "work".into(),
            name: "Work".into(),
            color: 0,
            user_name: "Jag Work".into(),
            user_email: "jag@work.fr".into(),
            sign_commits: true,
            ssh_key_path: "~/.ssh/id_work".into(),
            delete_worktree_branch: true,
            rules: vec![MatchingRule {
                kind: RuleKind::Path,
                pattern: "~/Dev/work/**".into(),
            }],
        }])
        .unwrap();
    let repo = home.join("Dev/work/app");
    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/push.sh");
    assert!(Command::new("sh")
        .arg(script)
        .arg(&repo)
        .arg("published")
        .status()
        .unwrap()
        .success());
    open_repository_in(&store, &repo, 1, &home).unwrap();
    overwrite_identity(&store, &repo, &home).unwrap();
    fs::write(repo.join("signed.txt"), "x\n").unwrap();
    git(&repo, &["add", "signed.txt"]);

    commit_checked(&store, &home, &repo, "feat: signed", "", false).unwrap();

    let signers = root.join("allowed_signers");
    let public = fs::read_to_string(home.join(".ssh/id_work.pub")).unwrap();
    fs::write(&signers, format!("jag@work.fr {public}")).unwrap();
    let verified = Command::new("git")
        .arg("-C")
        .arg(&repo)
        .arg("-c")
        .arg(format!("gpg.ssh.allowedSignersFile={}", signers.display()))
        .args(["verify-commit", "HEAD"])
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .output()
        .unwrap();
    assert!(verified.status.success());
    drop(_agent);
    let _ = fs::remove_dir_all(&root);
}
