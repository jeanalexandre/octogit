//! Un geste d'Octogit qui écrit des refs rend déjà le dépôt relu : la surveillance ne redemande pas une lecture
//! (explorer-l-historique CA-93). Un geste fait au terminal, si.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::mpsc::{self, Receiver};
use std::time::Duration;

use octogit_app::working_tree::{RepositoryChanged, ResetModeView};
use octogit_app::{attach, fetch, launch, open, working_tree};
use octogit_git::WorkingTreeWatcher;
use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

const EVENT: Duration = Duration::from_secs(5);
/// Plus long que la plus longue rafale du watcher.
const SILENCE: Duration = Duration::from_millis(600);
/// Hook `reference-transaction` : la ref est écrite, mais le geste dure plus que la plus longue rafale. Sans lui, un
/// geste finit avant la comparaison du watcher et ne serait jamais rapporté, même sans `RefsWrite`.
const SLOW_WRITE: &str = "[ \"$1\" != committed ] || sleep 0.6";

fn git(repo: &Path, args: &[&str]) {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .output()
        .unwrap();
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

/// Dépôt de `fixtures/branches.sh`, dans son propre dossier.
fn repository(name: &str) -> (PathBuf, PathBuf) {
    let dir = std::env::temp_dir().join(format!(
        "octogit-app-refs-watch-{}-{name}",
        std::process::id()
    ));
    let repo = dir.join("repo");
    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/branches.sh");
    assert!(Command::new("sh")
        .arg(script)
        .arg(&repo)
        .status()
        .unwrap()
        .success());
    (dir, repo)
}

fn hook(repo: &Path, name: &str, body: &str) {
    let hook = repo.join(".git/hooks").join(name);
    std::fs::write(&hook, format!("#!/bin/sh\n{body}\n")).unwrap();
    #[cfg(unix)]
    std::fs::set_permissions(&hook, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
}

fn watch(repo: &Path) -> (WorkingTreeWatcher, Receiver<RepositoryChanged>) {
    let (tx, events) = mpsc::channel();
    let watcher = working_tree::watch(
        repo,
        |_| {},
        |_| {},
        move |event| {
            let _ = tx.send(event);
        },
    )
    .unwrap();
    (watcher, events)
}

#[test]
fn explorer_l_historique_ca_93_only_a_change_made_outside_octogit_asks_for_a_new_reading() {
    let (dir, repo) = repository("gestures");
    hook(&repo, "reference-transaction", SLOW_WRITE);
    let head = launch::repository_view(&repo).unwrap().commits[0]
        .id
        .clone();
    let (_watcher, events) = watch(&repo);

    let origin = dir.join("repo-origin.git");
    let gestures: [(&str, &dyn Fn()); 9] = [
        ("Create branch", &|| {
            fetch::create_branch_repository(&repo, "topic", &head).unwrap();
        }),
        ("Rename", &|| {
            fetch::rename_branch_repository(&repo, "topic", "renamed").unwrap();
        }),
        ("Commit", &|| {
            std::fs::write(repo.join("new.txt"), "x\n").unwrap();
            working_tree::stage_all(&repo).unwrap();
            working_tree::commit(&repo, "From Octogit", "", false).unwrap();
        }),
        ("Reset", &|| {
            working_tree::reset_branch(&repo, &head, ResetModeView::Soft).unwrap();
        }),
        ("Stash", &|| {
            working_tree::stash_changes(&repo, None).unwrap();
        }),
        ("Checkout", &|| {
            fetch::checkout_repository(&repo, "main").unwrap();
        }),
        ("Delete local", &|| {
            fetch::delete_branch_repository(&repo, "renamed").unwrap();
        }),
        ("Create tag", &|| {
            fetch::create_tag_repository(&repo, "v9", &head, None).unwrap();
        }),
        ("Fetch", &|| {
            // `--prune` : une branche distante retirée, une autre ajoutée.
            git(&origin, &["branch", "-m", "feature/profiles", "moved"]);
            assert!(fetch::fetch_repository(&repo).unwrap().is_some());
        }),
    ];
    for (name, gesture) in gestures {
        gesture();
        assert!(events.recv_timeout(SILENCE).is_err(), "{name} is reported");
    }

    git(&repo, &["branch", "outside", "main"]);
    let event = events
        .recv_timeout(EVENT)
        .expect("the change made at the terminal is reported");
    assert_eq!(event.path, repo.to_string_lossy());
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn explorer_l_historique_ca_93_a_gesture_waiting_for_the_network_hides_no_change() {
    let (dir, repo) = repository("network");
    let home = dir.join("home");
    std::fs::create_dir_all(home.join(".ssh")).unwrap();
    std::fs::write(home.join(".ssh/id_work.pub"), "ssh-ed25519 AAAAwork work\n").unwrap();
    let store = Store::new(dir.join("data"));
    store
        .set_profiles(&[Profile {
            id: "work".into(),
            name: "Work".into(),
            color: 0,
            user_name: "Jag Work".into(),
            user_email: "jag@work.fr".into(),
            sign_commits: false,
            ssh_key_path: "~/.ssh/id_work".into(),
            delete_worktree_branch: true,
            rules: vec![MatchingRule {
                kind: RuleKind::Path,
                pattern: format!("{}/**", dir.display()),
            }],
        }])
        .unwrap();
    open::open_repository_in(&store, &repo, 1, &home).unwrap();
    attach::overwrite_identity(&store, &repo, &home).unwrap();

    // Le réseau : chaque geste s'annonce par `started`, puis attend `go`.
    let (started, go) = (dir.join("started"), dir.join("go"));
    let wait = format!(
        ": > '{}'; while [ ! -e '{}' ]; do sleep 0.05; done",
        started.display(),
        go.display()
    );
    hook(&repo, "pre-push", &wait);
    git(
        &repo,
        &[
            "config",
            "remote.origin.uploadpack",
            &format!("{wait}; git-upload-pack"),
        ],
    );
    let main = launch::repository_view(&repo).unwrap().commits[0]
        .id
        .clone();
    let (_watcher, events) = watch(&repo);

    let gestures: [(&str, &(dyn Fn() + Sync)); 4] = [
        ("Fetch", &|| {
            fetch::fetch_repository(&repo).unwrap();
        }),
        ("Push", &|| {
            fetch::push_repository(&store, &home, &repo).unwrap();
        }),
        ("Force push", &|| {
            fetch::force_push_repository(&store, &home, &repo, &main).unwrap();
        }),
        ("Delete on origin", &|| {
            fetch::delete_remote_branch_repository(&store, &home, &repo, "feature/profiles")
                .unwrap();
        }),
    ];
    for (i, (name, gesture)) in gestures.into_iter().enumerate() {
        let reported = std::thread::scope(|scope| {
            let running = scope.spawn(gesture);
            while !started.exists() && !running.is_finished() {
                std::thread::sleep(Duration::from_millis(10));
            }
            git(&repo, &["branch", &format!("outside-{i}"), "main"]);
            let reported = events.recv_timeout(EVENT).is_ok();
            // Avant toute assertion : le geste ne finit qu'une fois libéré.
            std::fs::write(&go, "").unwrap();
            running.join().unwrap();
            reported
        });
        assert!(started.exists(), "{name} did not reach the network");
        assert!(reported, "{name} hides a change made at the terminal");
        std::fs::remove_file(&started).unwrap();
        std::fs::remove_file(&go).unwrap();
        while events.recv_timeout(SILENCE).is_ok() {}
    }
    let _ = std::fs::remove_dir_all(&dir);
}
