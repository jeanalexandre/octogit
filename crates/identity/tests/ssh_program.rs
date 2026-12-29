//! Signature SSH d'un profil face au `gpg.ssh.program` de `~/.gitconfig` (issue #31) : un réglage global
//! vide ne casse pas la signature, un réglage global non vide reste utilisé, `~/.gitconfig` n'est pas écrit.

use std::fs;
use std::path::PathBuf;
use std::process::{Child, Command, Output, Stdio};

use octogit_identity::local::overwrite_profile;
use octogit_identity::{apply_profile, ApplyOutcome, Profile};

const EMPTY_PROGRAM: &str = "[gpg \"ssh\"]\n    program =\n";

struct Sandbox {
    root: PathBuf,
    home: PathBuf,
    repo: PathBuf,
    /// `ssh-agent` qui porte la clé du profil : `user.signingkey` est une clé publique littérale, que
    /// `ssh-keygen -Y sign` ne sait signer que par un agent (dépendance traitée par #32).
    agent: Child,
    socket: PathBuf,
}

impl Sandbox {
    /// `HOME` avec une vraie paire de clés `~/.ssh/id_work`, `~/.gitconfig` = `gitconfig`, et un dépôt avec
    /// un fichier indexé, sans identité locale.
    fn new(name: &str, gitconfig: &str) -> Self {
        let root = std::env::temp_dir().join(format!(
            "octogit-identity-ssh-program-{}-{name}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&root);
        let home = root.join("home");
        fs::create_dir_all(home.join(".ssh")).unwrap();
        assert!(Command::new("ssh-keygen")
            .args(["-q", "-t", "ed25519", "-N", "", "-C", "work", "-f"])
            .arg(home.join(".ssh/id_work"))
            .status()
            .unwrap()
            .success());
        fs::write(home.join(".gitconfig"), gitconfig).unwrap();
        let repo = root.join("repo");
        fs::create_dir_all(&repo).unwrap();
        // Chemin court : la longueur d'un socket Unix est limitée (104 octets sous macOS).
        let socket = std::env::temp_dir().join(format!("og31-{}-{name}.sock", std::process::id()));
        let _ = fs::remove_file(&socket);
        let agent = Command::new("ssh-agent")
            .arg("-D")
            .arg("-a")
            .arg(&socket)
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        for _ in 0..200 {
            if socket.exists() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
        assert!(Command::new("ssh-add")
            .arg("-q")
            .arg(home.join(".ssh/id_work"))
            .env("SSH_AUTH_SOCK", &socket)
            .stderr(Stdio::null())
            .status()
            .unwrap()
            .success());
        let sb = Sandbox {
            root,
            home,
            repo,
            agent,
            socket,
        };
        assert!(sb.git(&["init", "-q"]).status.success());
        fs::write(sb.repo.join("a.txt"), "a\n").unwrap();
        assert!(sb.git(&["add", "a.txt"]).status.success());
        sb
    }

    /// `git` dans le dépôt, avec ce `HOME` : `~/.gitconfig` du bac à sable est lu, comme dans l'application.
    fn git(&self, args: &[&str]) -> Output {
        Command::new("git")
            .arg("-C")
            .arg(&self.repo)
            .args(args)
            .env("HOME", &self.home)
            .env_remove("GIT_CONFIG_GLOBAL")
            .env_remove("XDG_CONFIG_HOME")
            .env("GIT_CONFIG_NOSYSTEM", "1")
            .env("SSH_AUTH_SOCK", &self.socket)
            .output()
            .unwrap()
    }

    fn commit(&self) -> Output {
        self.git(&["commit", "-q", "-m", "signed"])
    }

    fn head(&self) -> String {
        String::from_utf8_lossy(&self.git(&["cat-file", "-p", "HEAD"]).stdout).into_owned()
    }

    fn gitconfig(&self) -> Vec<u8> {
        fs::read(self.home.join(".gitconfig")).unwrap()
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = self.agent.kill();
        let _ = self.agent.wait();
        let _ = fs::remove_file(&self.socket);
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn work() -> Profile {
    Profile {
        id: "p1".into(),
        name: "Work".into(),
        color: 0,
        user_name: "Work User".into(),
        user_email: "work@example.org".into(),
        sign_commits: true,
        ssh_key_path: "~/.ssh/id_work".into(),
        delete_worktree_branch: true,
        rules: vec![],
    }
}

fn assert_signed(sb: &Sandbox) {
    let out = sb.commit();
    assert!(
        out.status.success(),
        "commit failed: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    let head = sb.head();
    assert!(head.contains("gpgsig"), "{head}");
    assert!(head.contains("BEGIN SSH SIGNATURE"), "{head}");
}

#[test]
fn an_empty_global_ssh_program_does_not_break_the_signature_of_a_written_profile() {
    let sb = Sandbox::new("written", EMPTY_PROGRAM);
    let before = sb.gitconfig();

    assert_eq!(
        apply_profile(&sb.repo, &work(), &sb.home).unwrap(),
        ApplyOutcome::Written
    );

    assert_signed(&sb);
    assert_eq!(sb.gitconfig(), before);
}

#[test]
fn an_empty_global_ssh_program_does_not_break_the_signature_after_overwrite() {
    let sb = Sandbox::new("overwrite", EMPTY_PROGRAM);
    let before = sb.gitconfig();
    assert!(sb
        .git(&["config", "--local", "user.name", "Someone Else"])
        .status
        .success());

    overwrite_profile(&sb.repo, &work(), &sb.home).unwrap();

    assert_signed(&sb);
    assert_eq!(sb.gitconfig(), before);
}

#[test]
fn a_repository_conform_before_the_fix_stays_conform_and_signs() {
    let sb = Sandbox::new("conform", EMPTY_PROGRAM);
    let before = sb.gitconfig();
    // Les six valeurs telles que les écrivait la version précédente, sans `gpg.ssh.program`.
    let key = sb.home.join(".ssh/id_work");
    let ssh = format!(
        "ssh -F none -i {} -o IdentitiesOnly=yes -o IdentityAgent=none",
        key.display()
    );
    let public = fs::read_to_string(sb.home.join(".ssh/id_work.pub")).unwrap();
    for (k, v) in [
        ("user.name", "Work User"),
        ("user.email", "work@example.org"),
        ("core.sshCommand", ssh.as_str()),
        ("commit.gpgsign", "true"),
        ("gpg.format", "ssh"),
        ("user.signingkey", public.trim()),
    ] {
        assert!(sb.git(&["config", "--local", k, v]).status.success());
    }
    assert!(!sb.commit().status.success(), "the bug is not reproduced");

    assert_eq!(
        apply_profile(&sb.repo, &work(), &sb.home).unwrap(),
        ApplyOutcome::Conform
    );
    assert_eq!(
        apply_profile(&sb.repo, &work(), &sb.home).unwrap(),
        ApplyOutcome::Conform
    );

    assert_signed(&sb);
    assert_eq!(sb.gitconfig(), before);
}

#[test]
fn without_global_ssh_program_the_local_config_gets_no_program() {
    let sb = Sandbox::new("absent", "");

    apply_profile(&sb.repo, &work(), &sb.home).unwrap();

    assert!(!sb
        .git(&["config", "--local", "--get", "gpg.ssh.program"])
        .status
        .success());
    assert_signed(&sb);
}

#[cfg(unix)]
#[test]
fn a_non_empty_global_ssh_program_is_still_used() {
    use std::os::unix::fs::PermissionsExt;

    let sb = Sandbox::new("custom", "");
    let marker = sb.root.join("signer-called");
    let signer = sb.root.join("signer");
    fs::write(
        &signer,
        format!(
            "#!/bin/sh\ntouch '{}'\nexec ssh-keygen \"$@\"\n",
            marker.display()
        ),
    )
    .unwrap();
    fs::set_permissions(&signer, fs::Permissions::from_mode(0o755)).unwrap();
    let gitconfig = format!("[gpg \"ssh\"]\n    program = {}\n", signer.display());
    fs::write(sb.home.join(".gitconfig"), &gitconfig).unwrap();

    assert_eq!(
        apply_profile(&sb.repo, &work(), &sb.home).unwrap(),
        ApplyOutcome::Written
    );

    assert_signed(&sb);
    assert!(marker.exists(), "the global gpg.ssh.program was not used");
    assert_eq!(sb.gitconfig(), gitconfig.as_bytes());
}
