//! Branches et tags changés au terminal (explorer-l-historique CA-93) : le watcher les rapporte, dans le worktree
//! principal comme dans un worktree lié. Dépôts de `fixtures/worktrees.sh` (voir `tests/worktree.rs`).

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::time::Duration;

use octogit_git::{read_refs_shown, RefsWrite, WorkingTreeWatcher};

const EVENT: Duration = Duration::from_secs(5);
/// Plus long que la plus longue rafale : passé ce délai, plus rien ne sera rapporté.
const SILENCE: Duration = Duration::from_millis(600);

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "octogit-refs-watch-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        // Git écrit des chemins réels dans `.git/worktrees/` : sous macOS, `/var` est un lien.
        let dir = dir.canonicalize().unwrap();
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/worktrees.sh");
        assert!(Command::new("sh")
            .arg(script)
            .arg(dir.join("repo"))
            .status()
            .unwrap()
            .success());
        Fixture(dir)
    }

    fn repo(&self) -> PathBuf {
        self.0.join("repo")
    }

    fn slot(&self, name: &str) -> PathBuf {
        self.0.join("repo-slots").join(name)
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn git(repo: &Path, args: &[&str]) {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .output()
        .unwrap();
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

/// Surveille `repo` ; un message à chaque demande de relecture du dépôt.
fn watch(repo: &Path) -> (WorkingTreeWatcher, Receiver<()>) {
    let (tx, rx) = mpsc::channel();
    let watcher = WorkingTreeWatcher::start_with_events(
        repo,
        |_| {},
        || {},
        move || {
            let _ = tx.send(());
        },
    )
    .unwrap();
    (watcher, rx)
}

/// Une rafale peut être rapportée en deux fois : elle est vidée avant le geste suivant.
fn drain(events: &Receiver<()>) {
    while events.recv_timeout(SILENCE).is_ok() {}
}

#[test]
fn explorer_l_historique_ca_93_a_branch_or_tag_changed_at_the_terminal_is_reported() {
    let fx = Fixture::new();
    // La distante avance sans que le dépôt le sache : seul le `git fetch` du terminal déplace `origin/main`.
    let origin = fx.0.join("repo-origin.git");
    git(&origin, &["update-ref", "refs/heads/main", "main~1"]);
    let gestures: [&[&str]; 9] = [
        &["branch", "topic/new", "main"],
        &["branch", "-f", "topic/new", "main~1"],
        &["branch", "-D", "topic/new"],
        &["tag", "v9", "main"],
        &["tag", "-f", "v9", "main~1"],
        &["tag", "-d", "v9"],
        &["fetch", "-q", "origin", "+main:refs/remotes/origin/main"],
        // Une ref rangée dans `packed-refs` n'a plus de fichier dans `refs/`.
        &["branch", "packed", "main"],
        &["branch", "-D", "packed"],
    ];
    for open in [fx.repo(), fx.slot("slot-1")] {
        git(
            &fx.repo(),
            &["update-ref", "refs/remotes/origin/main", "main"],
        );
        let (_watcher, events) = watch(&open);
        drain(&events);
        for gesture in gestures {
            if gesture == ["branch", "-D", "packed"] {
                git(&fx.repo(), &["pack-refs", "--all"]);
                assert!(!fx.repo().join(".git/refs/heads/packed").exists());
                assert!(
                    events.recv_timeout(SILENCE).is_err(),
                    "packing moves no ref"
                );
            }
            git(&fx.repo(), gesture);
            events
                .recv_timeout(EVENT)
                .unwrap_or_else(|_| panic!("{}: {gesture:?} is not reported", open.display()));
            drain(&events);
        }
    }
}

#[test]
fn explorer_l_historique_ca_93_a_modified_file_does_not_ask_for_the_refs_again() {
    let fx = Fixture::new();
    for open in [fx.repo(), fx.slot("slot-1")] {
        let (_watcher, events) = watch(&open);
        std::fs::write(open.join("outside.txt"), "x\n").unwrap();
        git(&open, &["add", "outside.txt"]);
        assert!(events.recv_timeout(SILENCE).is_err());
    }
}

#[test]
fn explorer_l_historique_ca_93_a_branch_changed_before_the_watcher_starts_is_reported() {
    let fx = Fixture::new();
    read_refs_shown(&fx.repo()).unwrap();
    git(&fx.repo(), &["branch", "between", "main"]);
    let (_watcher, events) = watch(&fx.repo());
    events
        .recv_timeout(EVENT)
        .expect("the change made since the reading is reported");
}

#[test]
fn explorer_l_historique_ca_93_a_gesture_of_octogit_is_not_reported_unless_it_fails() {
    let fx = Fixture::new();
    let repo = fx.repo();
    read_refs_shown(&repo).unwrap();
    let (_watcher, events) = watch(&repo);

    // Réussi : le dépôt relu est rendu à l'interface avant la fin du geste, aussi long soit-il.
    let write = RefsWrite::start(&repo);
    git(&repo, &["branch", "topic", "main"]);
    assert!(events.recv_timeout(SILENCE).is_err(), "still running");
    read_refs_shown(&repo).unwrap();
    drop(write);
    assert!(events.recv_timeout(SILENCE).is_err(), "already shown");

    // En échec : l'interface n'a rien reçu, le watcher rapporte ce que le geste a laissé.
    let write = RefsWrite::start(&repo);
    git(&repo, &["branch", "left-behind", "main"]);
    assert!(events.recv_timeout(SILENCE).is_err(), "still running");
    drop(write);
    events.recv_timeout(EVENT).expect("what is left behind");
}

#[test]
fn explorer_l_historique_ca_93_a_fetch_of_octogit_waiting_for_the_network_hides_no_change() {
    let fx = Fixture::new();
    let repo = fx.repo();
    read_refs_shown(&repo).unwrap();
    let (_watcher, events) = watch(&repo);

    let write = RefsWrite::remote(&repo);
    git(&repo, &["branch", "topic", "main"]);
    events
        .recv_timeout(EVENT)
        .expect("a local branch is reported during the fetch");
    drain(&events);

    // Le fetch lui-même commence à écrire (`--prune` retire les branches distantes d'abord).
    git(&repo, &["update-ref", "-d", "refs/remotes/origin/main"]);
    assert!(events.recv_timeout(SILENCE).is_err(), "still fetching");
    read_refs_shown(&repo).unwrap();
    drop(write);
    assert!(events.recv_timeout(SILENCE).is_err(), "already shown");
}
