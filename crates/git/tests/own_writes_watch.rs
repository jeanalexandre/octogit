//! Surveillance de l'arbre de travail pendant les écritures d'Octogit de `WorkingChanges` : Stage, Unstage,
//! Discard, commit, amend, Stash et Pop (preparer-un-commit CA-4 et CA-51). La relecture qui suit l'écriture de Git est
//! retenue 1 s, quelle que soit la machine : le watcher, qui relit après 100 ms de calme, a tout le temps de passer
//! avant elle.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use octogit_git::{
    amend_message, commit, discard_all, discard_file, read_working_diff, read_working_tree,
    read_working_tree_shown, stage_all, stage_file, stage_lines, stash_apply, stash_conflict_abort,
    stash_conflict_done, stash_pop, stash_push, unstage_all, unstage_file, unstage_lines,
    ChangeStatus, DiffLineKind, FileDiffContent, GitError, WorkingTree, WorkingTreeWatcher,
};

/// `fixtures/wip.sh` : `file.txt` modifié et `notes.txt` non suivi (non indexés), `keep.txt` modifié (indexé).
struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "octogit-own-writes-watch-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/wip.sh");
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

    /// Retient 1 s la première lecture de l'arbre qui suit l'écriture de Git, annoncée par `hook` ; les suivantes
    /// sont immédiates. `slow.txt`, propre, est daté dans le futur : l'index ne suffit jamais à le dire inchangé,
    /// chaque lecture passe donc son contenu au filtre `clean`.
    fn slow_down_the_read_after(&self, hook: &str) {
        self.sh(&format!(
            r#"printf 'slow\n' > slow.txt
git add slow.txt
git commit -q -m "Add slow" -- slow.txt
touch -t 209901010000 slow.txt
git update-index --refresh > /dev/null || true
cat > ../clean.sh <<'END'
dir=$(dirname "$0")
if [ -e "$dir/written" ] && mkdir "$dir/slowed" 2>/dev/null; then sleep 1; fi
cat
END
git config filter.slow.clean "sh '$(cd .. && pwd)/clean.sh'"
printf 'slow.txt filter=slow\n' > .git/info/attributes
mkdir -p .git/hooks
printf '#!/bin/sh\n: > "%s/written"\n' "$(cd .. && pwd)" > .git/hooks/{hook}
chmod +x .git/hooks/{hook}"#
        ));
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

type Write = fn(&Path) -> Result<WorkingTree, GitError>;

/// Fait `prepare`, puis `write` avec une relecture lente : l'arbre change, et le watcher ne publie rien, ni
/// pendant ni après.
fn assert_nothing_is_published(name: &str, hook: &str, prepare: &str, write: Write) {
    let fx = Fixture::new();
    fx.sh(prepare);
    fx.slow_down_the_read_after(hook);
    assert_nothing_is_published_in(&fx, name, write);
}

/// Comme `assert_nothing_is_published`, dans un dépôt dont la relecture est déjà ralentie.
fn assert_nothing_is_published_in(fx: &Fixture, name: &str, write: Write) {
    let before = read_working_tree(&fx.repo()).unwrap();
    let (_watcher, rx) = watch(&fx.repo());
    let started = Instant::now();
    let after = write(&fx.repo()).unwrap_or_else(|e| panic!("{name}: {e}"));
    assert!(
        started.elapsed() > Duration::from_millis(950),
        "{name}: the read after the write must be slow: {:?}",
        started.elapsed()
    );
    assert_ne!(after, before, "{name}: the write changes the tree");
    let mut published: Vec<WorkingTree> = rx.try_iter().collect();
    published.extend(rx.recv_timeout(Duration::from_millis(700)));
    assert_eq!(published, [], "{name}: nothing is published");
}

#[test]
fn preparer_un_commit_ca_4_a_stage_all_read_back_slowly_is_not_reported() {
    assert_nothing_is_published("Stage all", "post-index-change", "", stage_all);
}

#[test]
fn preparer_un_commit_ca_4_an_unstage_all_read_back_slowly_is_not_reported() {
    assert_nothing_is_published("Unstage all", "post-index-change", "", unstage_all);
}

#[test]
fn preparer_un_commit_ca_4_a_commit_read_back_slowly_is_not_reported() {
    assert_nothing_is_published("Commit", "post-commit", "", |repo| {
        commit(repo, "Edit keep", "", false)
    });
}

#[test]
fn preparer_un_commit_ca_4_an_amend_read_back_slowly_is_not_reported() {
    assert_nothing_is_published("Amend", "post-commit", "", |repo| {
        commit(repo, "Add slow, edit keep", "", true)
    });
}

/// Rangs des lignes changées de `file` dans son diff de travail (`staged` faux) ou indexé.
fn changed_lines(repo: &Path, file: &str, staged: bool) -> Vec<u32> {
    match read_working_diff(repo, file, staged).unwrap().content {
        FileDiffContent::Text(lines) => (0u32..)
            .zip(&lines)
            .filter(|(_, l)| l.kind != DiffLineKind::Context)
            .map(|(i, _)| i)
            .collect(),
        other => panic!("{other:?}"),
    }
}

#[test]
fn preparer_un_commit_ca_4_a_file_or_lines_staged_or_unstaged_and_read_back_slowly_are_not_reported(
) {
    let writes: [(&str, Write); 4] = [
        ("Stage file", |repo| stage_file(repo, "file.txt")),
        ("Unstage file", |repo| unstage_file(repo, "keep.txt")),
        ("Stage lines", |repo| {
            stage_lines(repo, "file.txt", &changed_lines(repo, "file.txt", false))
        }),
        ("Unstage lines", |repo| {
            unstage_lines(repo, "keep.txt", &changed_lines(repo, "keep.txt", true))
        }),
    ];
    for (name, write) in writes {
        assert_nothing_is_published(name, "post-index-change", "", write);
    }
}

#[test]
fn preparer_un_commit_ca_4_a_discard_read_back_slowly_is_not_reported() {
    let writes: [(&str, Write); 3] = [
        ("Discard all", discard_all),
        ("Discard an unstaged file", |repo| {
            discard_file(repo, "file.txt", false)
        }),
        ("Discard a staged file", |repo| {
            discard_file(repo, "keep.txt", true)
        }),
    ];
    for (name, write) in writes {
        assert_nothing_is_published(name, "post-index-change", "", write);
    }
}

#[test]
fn preparer_un_commit_ca_4_a_stash_a_pop_or_an_apply_read_back_slowly_is_not_reported() {
    let stash = "git stash push -q --include-untracked";
    let writes: [(&str, &str, Write); 3] = [
        ("Stash", "", |repo| stash_push(repo, None)),
        ("Pop", stash, |repo| stash_pop(repo, None)),
        ("Apply", stash, |repo| stash_apply(repo, "stash@{0}")),
    ];
    for (name, prepare, write) in writes {
        assert_nothing_is_published(name, "post-index-change", prepare, write);
    }
}

#[test]
fn preparer_un_commit_ca_4_a_done_or_an_abort_of_a_conflicting_pop_read_back_slowly_is_not_reported(
) {
    let writes: [(&str, &str, Write); 2] = [
        (
            "Done",
            "printf 'resolved\\n' > file.txt; git add file.txt",
            stash_conflict_done,
        ),
        ("Abort", "", |repo| stash_conflict_abort(repo, "stash@{0}")),
    ];
    for (name, resolve, write) in writes {
        let fx = Fixture::new();
        fx.sh("git reset -q --hard
            rm notes.txt
            printf 'stashed\\n' > file.txt
            git stash push -q
            printf 'committed\\n' > file.txt
            git commit -q -a -m 'Edit file'");
        fx.slow_down_the_read_after("post-index-change");
        // Le Pop en conflit a lui-même écrit l'index : la relecture lente est réarmée pour `write`.
        fx.sh(&format!(
            "if git stash pop -q > /dev/null 2>&1; then exit 1; fi
            {resolve}
            rm -rf ../written ../slowed"
        ));
        assert_nothing_is_published_in(&fx, name, write);
    }
}

/// Modifie `outside.txt` hors d'Octogit : il est rapporté en moins de 1 s.
fn assert_an_outside_change_is_reported(name: &str, repo: &Path, rx: &mpsc::Receiver<WorkingTree>) {
    // L'opération et sa fin sont passées : seul ce qui suit compte.
    std::thread::sleep(Duration::from_millis(600));
    let _: Vec<WorkingTree> = rx.try_iter().collect();
    let started = Instant::now();
    std::fs::write(repo.join("outside.txt"), "from an editor\n").unwrap();
    let tree = rx
        .recv_timeout(Duration::from_secs(5))
        .unwrap_or_else(|_| panic!("{name}: the change is reported"));
    assert!(
        started.elapsed() < Duration::from_secs(1),
        "{name}: {:?}",
        started.elapsed()
    );
    assert!(
        tree.unstaged
            .iter()
            .any(|f| f.path == "outside.txt" && f.status == ChangeStatus::Untracked),
        "{name}: {tree:?}"
    );
}

const OPERATIONS: [(&str, Write); 4] = [
    ("Stage all", stage_all),
    ("Unstage all", unstage_all),
    ("Commit", |repo| commit(repo, "Edit keep", "", false)),
    ("Amend", |repo| commit(repo, "Edit keep", "", true)),
];

#[test]
fn preparer_un_commit_ca_4_a_change_made_outside_octogit_after_its_own_write_is_reported_in_under_a_second(
) {
    for (name, write) in OPERATIONS {
        let fx = Fixture::new();
        let (_watcher, rx) = watch(&fx.repo());
        write(&fx.repo()).unwrap_or_else(|e| panic!("{name}: {e}"));
        assert_an_outside_change_is_reported(name, &fx.repo(), &rx);
    }
}

#[test]
fn preparer_un_commit_ca_4_a_change_made_outside_octogit_after_a_refused_write_is_reported_in_under_a_second(
) {
    for (name, write) in OPERATIONS {
        let fx = Fixture::new();
        let (_watcher, rx) = watch(&fx.repo());
        // Un autre `git` tient l'index : toute écriture est refusée.
        let index_lock = fx.repo().join(".git/index.lock");
        std::fs::write(&index_lock, "").unwrap();
        let refused = write(&fx.repo());
        assert!(refused.is_err(), "{name}: {refused:?}");
        std::fs::remove_file(&index_lock).unwrap();
        assert_an_outside_change_is_reported(name, &fx.repo(), &rx);
    }
}

/// Sur un refus, l'interface ne relit pas l'arbre : la surveillance lui donne ce que le hook a laissé.
#[test]
fn preparer_un_commit_ca_4_a_file_edited_by_a_hook_that_refuses_the_commit_is_reported() {
    let fx = Fixture::new();
    fx.sh("mkdir -p .git/hooks
        printf '#!/bin/sh\\necho formatted > hook.txt\\nsleep 1\\nexit 1\\n' > .git/hooks/pre-commit
        chmod +x .git/hooks/pre-commit");
    let (_watcher, rx) = watch(&fx.repo());
    assert!(commit(&fx.repo(), "Edit keep", "", false).is_err());
    let tree = rx
        .recv_timeout(Duration::from_secs(5))
        .expect("the tree left by the hook is reported");
    assert_eq!(tree, read_working_tree(&fx.repo()).unwrap());
    assert!(tree.unstaged.iter().any(|f| f.path == "hook.txt"));
}

/// Un Pop refusé après avoir écrit une partie du stash : l'arbre qu'il laisse est rapporté.
#[test]
fn preparer_un_commit_ca_4_the_tree_left_by_a_refused_pop_is_reported() {
    let fx = Fixture::new();
    fx.sh("git stash push -q --include-untracked
        printf 'in the way\\n' > notes.txt");
    let (_watcher, rx) = watch(&fx.repo());
    let before = read_working_tree(&fx.repo()).unwrap();
    let refused = stash_pop(&fx.repo(), None);
    assert!(refused.is_err(), "{refused:?}");
    let left = read_working_tree(&fx.repo()).unwrap();
    assert_ne!(left, before, "Git restores the tracked files, then refuses");
    let published = std::iter::from_fn(|| rx.recv_timeout(Duration::from_millis(1500)).ok()).last();
    assert_eq!(published, Some(left));
}

/// Fait `write` avec un hook `pre-commit` qui attend, puis sort avec `exit` ; `outside.txt` est créé hors d'Octogit
/// pendant l'attente, et rien n'est publié avant la fin du hook. Rend le résultat de `write`.
fn change_a_file_during_the_hook(
    name: &str,
    fx: &Fixture,
    rx: &mpsc::Receiver<WorkingTree>,
    write: Write,
) -> Result<WorkingTree, GitError> {
    let repo = fx.repo();
    std::thread::scope(|scope| {
        let writing = scope.spawn(|| write(&repo));
        let deadline = Instant::now() + Duration::from_secs(10);
        while !fx.0.join("hook-started").exists() {
            assert!(Instant::now() < deadline, "{name}: the hook starts");
            std::thread::sleep(Duration::from_millis(20));
        }
        std::fs::write(repo.join("outside.txt"), "from an editor\n").unwrap();
        let during = rx.recv_timeout(Duration::from_millis(1200)).ok();
        std::fs::write(fx.0.join("hook-released"), "").unwrap();
        assert_eq!(during, None, "{name}: nothing is published during the hook");
        writing.join().unwrap()
    })
}

fn has_outside_file(tree: &WorkingTree) -> bool {
    tree.unstaged
        .iter()
        .any(|f| f.path == "outside.txt" && f.status == ChangeStatus::Untracked)
}

const COMMITS: [(&str, Write); 3] = [
    ("Commit", |repo| commit(repo, "Edit keep", "", false)),
    ("Amend", |repo| commit(repo, "Edit keep", "", true)),
    ("Amend message", |repo| amend_message(repo, "Add keep!", "")),
];

/// Hook qui attend `hook-released` (au plus 20 s : un test en échec ne reste pas bloqué), puis sort avec `exit`.
fn waiting_hook(exit: u8) -> String {
    format!(
        r#"mkdir -p .git/hooks
cat > .git/hooks/pre-commit <<'END'
#!/bin/sh
: > ../hook-started
n=0
while [ ! -e ../hook-released ] && [ $n -lt 400 ]; do sleep 0.05; n=$((n + 1)); done
exit {exit}
END
chmod +x .git/hooks/pre-commit"#
    )
}

#[test]
fn preparer_un_commit_ca_51_a_change_made_outside_octogit_during_a_commit_comes_with_its_result() {
    for (name, write) in COMMITS {
        let fx = Fixture::new();
        fx.sh(&waiting_hook(0));
        let (_watcher, rx) = watch(&fx.repo());
        let tree = change_a_file_during_the_hook(name, &fx, &rx, write)
            .unwrap_or_else(|e| panic!("{name}: {e}"));
        assert!(has_outside_file(&tree), "{name}: {tree:?}");
        let after = rx.recv_timeout(Duration::from_millis(700)).ok();
        assert_eq!(after, None, "{name}: the result is not published again");
    }
}

#[test]
fn preparer_un_commit_ca_51_a_change_made_outside_octogit_during_a_refused_commit_is_reported_in_under_a_second(
) {
    for (name, write) in COMMITS {
        let fx = Fixture::new();
        fx.sh(&waiting_hook(1));
        let (_watcher, rx) = watch(&fx.repo());
        let refused = change_a_file_during_the_hook(name, &fx, &rx, write);
        assert!(refused.is_err(), "{name}: {refused:?}");
        let tree = rx
            .recv_timeout(Duration::from_secs(1))
            .unwrap_or_else(|_| panic!("{name}: the change is reported in under a second"));
        assert!(has_outside_file(&tree), "{name}: {tree:?}");
    }
}
