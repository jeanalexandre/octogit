//! Surveillance de l'arbre de travail pendant un checkout lancé par Octogit (gerer-les-branches CA-1, CA-5 ;
//! explorer-l-historique CA-31, CA-32 ; preparer-un-commit CA-4). Dépôts de `fixtures/slow-checkout.sh` :
//! un `git switch` qui dure plus de 1 s, quelle que soit la machine, pendant lequel l'arbre est réécrit sous
//! l'ancien index.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use octogit_git::{
    checkout, read_working_tree, read_working_tree_shown, ChangeStatus, CheckoutError, WorkingTree,
    WorkingTreeWatcher, FETCH_TIMEOUT,
};

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "octogit-checkout-watch-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/slow-checkout.sh");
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

    /// Lance un script `sh` dans le dépôt.
    fn sh(&self, script: &str) {
        assert!(Command::new("sh")
            .args(["-ec", script])
            .current_dir(self.repo())
            .status()
            .unwrap()
            .success());
    }

    fn current_branch(&self) -> String {
        let out = Command::new("git")
            .arg("-C")
            .arg(self.repo())
            .args(["branch", "--show-current"])
            .output()
            .unwrap();
        String::from_utf8_lossy(&out.stdout).trim().to_string()
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

/// Lance le watcher comme l'application : l'état montré est lu d'abord, puis surveillé.
fn watch(repo: &Path) -> (WorkingTreeWatcher, mpsc::Receiver<WorkingTree>) {
    read_working_tree_shown(repo).unwrap();
    let (tx, rx) = mpsc::channel();
    let watcher = WorkingTreeWatcher::start(repo, move |tree| {
        let _ = tx.send(tree);
    })
    .unwrap();
    (watcher, rx)
}

type Listed = Vec<(String, ChangeStatus)>;

fn names(tree: &WorkingTree) -> (Listed, Listed) {
    let list = |files: &[octogit_git::FileChange]| {
        files
            .iter()
            .map(|f| (f.path.clone(), f.status))
            .collect::<Vec<_>>()
    };
    (list(&tree.unstaged), list(&tree.staged))
}

/// Un checkout lent, sur un arbre propre : rien n'est publié, ni pendant, ni après.
#[test]
fn a_slow_checkout_on_a_clean_tree_publishes_no_working_tree() {
    let fx = Fixture::new();
    let (_watcher, rx) = watch(&fx.repo());
    let started = Instant::now();
    checkout(&fx.repo(), "main", FETCH_TIMEOUT).unwrap();
    assert!(
        started.elapsed() > Duration::from_millis(400),
        "the fixture checkout must outlast LONGEST_BURST: {:?}",
        started.elapsed()
    );
    assert_eq!(fx.current_branch(), "main");
    let published: Vec<WorkingTree> = rx.try_iter().collect();
    assert_eq!(published, [], "nothing is published during the checkout");
    // Après : l'arbre lu est propre, et aucun état lu pendant le checkout ne vient le remplacer.
    assert!(read_working_tree_shown(&fx.repo()).unwrap().is_clean());
    assert_eq!(
        rx.recv_timeout(Duration::from_millis(1500)).ok(),
        None,
        "nothing is published after the checkout"
    );
}

/// Des modifications compatibles avec les deux branches : seules elles sont publiées, pendant et après.
#[test]
fn a_slow_checkout_with_compatible_changes_publishes_only_those_changes() {
    let fx = Fixture::new();
    std::fs::write(fx.repo().join("shared.txt"), "shared, edited\n").unwrap();
    std::fs::write(fx.repo().join("notes.md"), "new\n").unwrap();
    let expected = (
        vec![
            ("notes.md".to_string(), ChangeStatus::Untracked),
            ("shared.txt".to_string(), ChangeStatus::Modified),
        ],
        vec![],
    );
    assert_eq!(names(&read_working_tree(&fx.repo()).unwrap()), expected);
    let (_watcher, rx) = watch(&fx.repo());
    checkout(&fx.repo(), "main", FETCH_TIMEOUT).unwrap();
    assert_eq!(fx.current_branch(), "main");
    let mut published: Vec<WorkingTree> = rx.try_iter().collect();
    published.extend(rx.recv_timeout(Duration::from_millis(1500)));
    for tree in &published {
        assert_eq!(
            names(tree),
            expected,
            "a published state lists only the changes"
        );
    }
    assert_eq!(names(&read_working_tree(&fx.repo()).unwrap()), expected);
}

/// Après un checkout réussi, la surveillance rapporte toujours un fichier modifié hors d'Octogit en moins de 1 s.
#[test]
fn a_change_made_outside_octogit_after_a_checkout_is_reported_in_under_a_second() {
    let fx = Fixture::new();
    let (_watcher, rx) = watch(&fx.repo());
    checkout(&fx.repo(), "main", FETCH_TIMEOUT).unwrap();
    // Le checkout et sa fin sont passés : seul ce qui suit compte.
    std::thread::sleep(Duration::from_millis(600));
    let _: Vec<WorkingTree> = rx.try_iter().collect();
    let started = Instant::now();
    std::fs::write(fx.repo().join("tracked-01.txt"), "from an editor\n").unwrap();
    let tree = rx
        .recv_timeout(Duration::from_secs(5))
        .expect("the change is reported");
    assert!(
        started.elapsed() < Duration::from_secs(1),
        "{:?}",
        started.elapsed()
    );
    assert_eq!(
        names(&tree).0,
        [("tracked-01.txt".to_string(), ChangeStatus::Modified)]
    );
}

/// Après un checkout refusé par Git, la surveillance rapporte toujours un fichier modifié hors d'Octogit.
#[test]
fn a_change_made_outside_octogit_after_a_refused_checkout_is_reported_in_under_a_second() {
    let fx = Fixture::new();
    std::fs::write(fx.repo().join("tracked-01.txt"), "would be overwritten\n").unwrap();
    let (_watcher, rx) = watch(&fx.repo());
    let refused = checkout(&fx.repo(), "main", FETCH_TIMEOUT);
    assert!(
        matches!(refused, Err(CheckoutError::Failed { .. })),
        "{refused:?}"
    );
    assert_eq!(fx.current_branch(), "feature");
    std::thread::sleep(Duration::from_millis(600));
    let _: Vec<WorkingTree> = rx.try_iter().collect();
    let started = Instant::now();
    std::fs::write(fx.repo().join("tracked-02.txt"), "from an editor\n").unwrap();
    let tree = rx
        .recv_timeout(Duration::from_secs(5))
        .expect("the change is reported");
    assert!(
        started.elapsed() < Duration::from_secs(1),
        "{:?}",
        started.elapsed()
    );
    assert_eq!(
        names(&tree).0,
        [
            ("tracked-01.txt".to_string(), ChangeStatus::Modified),
            ("tracked-02.txt".to_string(), ChangeStatus::Modified)
        ]
    );
}

/// États publiés jusqu'à 1,5 s de calme.
fn published_until_quiet(rx: &mpsc::Receiver<WorkingTree>) -> Vec<WorkingTree> {
    std::iter::from_fn(|| rx.recv_timeout(Duration::from_millis(1500)).ok()).collect()
}

/// Un checkout en échec ne fait pas relire l'arbre à l'interface : la surveillance lui donne l'état laissé par
/// l'échec, et lui seul (jamais un état passager).
fn assert_only_the_final_tree_is_published(repo: &Path, rx: &mpsc::Receiver<WorkingTree>) {
    let published = published_until_quiet(rx);
    let left = read_working_tree(repo).unwrap();
    assert!(!left.is_clean(), "the failure leaves a modified tree");
    assert!(!published.is_empty(), "the tree left behind is published");
    for tree in &published {
        assert_eq!(names(tree), names(&left));
    }
}

#[test]
fn a_checkout_that_times_out_halfway_publishes_the_tree_it_leaves() {
    let fx = Fixture::new();
    let (_watcher, rx) = watch(&fx.repo());
    let result = checkout(&fx.repo(), "main", Duration::from_millis(600));
    assert!(
        matches!(result, Err(CheckoutError::TimedOut { .. })),
        "{result:?}"
    );
    assert_only_the_final_tree_is_published(&fx.repo(), &rx);
}

#[test]
fn a_checkout_whose_hook_edits_a_file_and_fails_publishes_that_edit() {
    let fx = Fixture::new();
    fx.sh("mkdir -p .git/hooks
        printf '#!/bin/sh\\necho edited > shared.txt\\nexit 1\\n' > .git/hooks/post-checkout
        chmod +x .git/hooks/post-checkout");
    let (_watcher, rx) = watch(&fx.repo());
    let result = checkout(&fx.repo(), "main", FETCH_TIMEOUT);
    assert!(
        matches!(result, Err(CheckoutError::Failed { .. })),
        "{result:?}"
    );
    assert_only_the_final_tree_is_published(&fx.repo(), &rx);
    assert_eq!(
        names(&read_working_tree(&fx.repo()).unwrap()).0,
        [("shared.txt".to_string(), ChangeStatus::Modified)]
    );
}

/// Un fichier modifié hors d'Octogit juste avant un checkout refusé, donc pas encore rapporté, l'est après le refus.
#[test]
fn a_change_made_just_before_a_refused_checkout_is_reported() {
    let fx = Fixture::new();
    let (_watcher, rx) = watch(&fx.repo());
    std::fs::write(fx.repo().join("tracked-01.txt"), "would be overwritten\n").unwrap();
    let refused = checkout(&fx.repo(), "main", FETCH_TIMEOUT);
    assert!(
        matches!(refused, Err(CheckoutError::Failed { .. })),
        "{refused:?}"
    );
    assert_only_the_final_tree_is_published(&fx.repo(), &rx);
}

/// Une lecture commencée avant le checkout et finie après lui est jetée : son état n'est plus celui de l'arbre.
/// Le filtre `clean` retient la première lecture de `shared.txt` modifié (celle du watcher) jusqu'à `go`.
#[test]
fn a_read_overlapped_by_a_checkout_is_never_published() {
    let fx = Fixture::new();
    fx.sh(r#"cat > ../clean.sh <<'END'
dir=$(dirname "$0")
content=$(cat)
if [ "$content" = SHARED ] && mkdir "$dir/reading" 2>/dev/null; then
  n=0
  while [ ! -e "$dir/go" ] && [ "$n" -lt 400 ]; do sleep 0.05; n=$((n + 1)); done
fi
printf '%s\n' "$content"
END
git config filter.slow.clean "sh '$(cd .. && pwd)/clean.sh'""#);
    let (_watcher, rx) = watch(&fx.repo());
    // Même taille que l'original : seul le contenu, donc le filtre, dit que le fichier est modifié.
    std::fs::write(fx.repo().join("shared.txt"), "SHARED\n").unwrap();
    let started = Instant::now();
    while !fx.0.join("reading").exists() {
        assert!(
            started.elapsed() < Duration::from_secs(10),
            "the watcher never read shared.txt"
        );
        std::thread::sleep(Duration::from_millis(10));
    }
    checkout(&fx.repo(), "main", FETCH_TIMEOUT).unwrap();
    std::fs::write(fx.repo().join("shared.txt"), "shared\n").unwrap();
    std::fs::write(fx.0.join("go"), "").unwrap();
    assert_eq!(published_until_quiet(&rx), []);
    assert!(read_working_tree(&fx.repo()).unwrap().is_clean());
}
