//! Nombre de processus `git` lancés par un retour dans la fenêtre (`onFocus` de `App.svelte`) : les cinq
//! commandes relues, sur un dépôt de 3 commits rattaché à un profil sans signature et conforme. Un faux `git`
//! placé devant le vrai dans le `PATH` compte les lancements. Binaire de test à part : le `PATH` et les
//! variables du processus sont modifiés.

#![cfg(unix)]

use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

fn real_git() -> PathBuf {
    let out = Command::new("sh")
        .args(["-c", "command -v git"])
        .output()
        .unwrap();
    PathBuf::from(String::from_utf8(out.stdout).unwrap().trim())
}

#[test]
fn focus_return_launches_at_most_eight_git_processes() {
    let root = std::env::temp_dir().join(format!("octogit-count-{}", std::process::id()));
    let _ = fs::remove_dir_all(&root);
    let home = root.join("home");
    let data = root.join("data");
    fs::create_dir_all(home.join(".ssh")).unwrap();
    fs::write(home.join(".ssh/id_work.pub"), "ssh-ed25519 AAAAwork work\n").unwrap();

    let repo = home.join("Dev/work/app");
    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/simple.sh");
    assert!(Command::new("sh")
        .arg(script)
        .arg(&repo)
        .status()
        .unwrap()
        .success());

    let profile = Profile {
        id: "p1".into(),
        name: "Work".into(),
        color: 2,
        user_name: "Alice Martin".into(),
        user_email: "alice@example.com".into(),
        sign_commits: false,
        ssh_key_path: "~/.ssh/id_work".into(),
        delete_worktree_branch: true,
        rules: vec![MatchingRule {
            kind: RuleKind::Path,
            pattern: "~/Dev/work/**".into(),
        }],
    };
    Store::new(&data)
        .set_profiles(std::slice::from_ref(&profile))
        .unwrap();
    // La fixture a une identité locale sans `core.sshCommand` : on l'aligne sur le profil, hors comptage.
    octogit_identity::local::overwrite_profile(&repo, &profile, &home).unwrap();

    let bin = root.join("bin");
    fs::create_dir_all(&bin).unwrap();
    let log = root.join("git.log");
    let fake = bin.join("git");
    fs::write(
        &fake,
        format!(
            "#!/bin/sh\necho \"$*\" >> '{}'\nexec '{}' \"$@\"\n",
            log.display(),
            real_git().display()
        ),
    )
    .unwrap();
    fs::set_permissions(&fake, fs::Permissions::from_mode(0o755)).unwrap();

    let path = std::env::var("PATH").unwrap_or_default();
    std::env::set_var("PATH", format!("{}:{path}", bin.display()));
    std::env::set_var("HOME", &home);
    std::env::set_var("OCTOGIT_DATA_DIR", &data);
    std::env::set_var("GIT_CONFIG_GLOBAL", "/dev/null");
    std::env::set_var("GIT_CONFIG_NOSYSTEM", "1");

    let p = repo.to_string_lossy().into_owned();
    tauri::async_runtime::block_on(async {
        use octogit_app::commands as c;
        let view = c::open_repository(p.clone()).await;
        assert!(view.is_ok(), "the repository opens");
        assert!(
            c::get_identity_mismatch(p.clone()).await.is_none(),
            "the repository is conform"
        );
        let _ = c::get_push_check(p.clone()).await;
        let _ = c::read_operation(p.clone()).await;
        let _ = c::get_force_push_check(p.clone()).await;
    });

    let launched = fs::read_to_string(&log).unwrap_or_default();
    let count = launched.lines().count();
    assert!(
        count <= 8,
        "{count} git processes on a focus return:\n{launched}"
    );
    let _ = fs::remove_dir_all(&root);
}
