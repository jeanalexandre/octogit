//! Worktrees d'un dépôt (utiliser-les-worktrees). Dépôts de `fixtures/worktrees.sh` : `main` courante dans le worktree
//! principal, `slot-1` sur `feature/profiles` (en avance de 1 sur `origin/feature/profiles`), `slot-2` en HEAD
//! détachée sur un commit sans ref, `slot-10` sur `chore/ten`.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::mpsc;
use std::time::Duration;

use octogit_git::{
    checkout, commit, delete_branch, delete_worktree, fetch_all, head_commit, main_worktree,
    plan_delete_branch, plan_delete_worktree, push, read_commits, read_refs, read_working_tree,
    read_working_tree_shown, read_worktrees, stash_pop, stash_push, BranchError, CheckoutError,
    DeleteWorktreeError, RefKind, WorkingTreeWatcher, Worktree, FETCH_TIMEOUT,
};

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        Self::of("worktrees.sh")
    }

    fn of(script: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "octogit-worktree-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        std::fs::create_dir_all(&dir).unwrap();
        // Git écrit des chemins réels dans `.git/worktrees/` : sous macOS, `/var` est un lien.
        let dir = dir.canonicalize().unwrap();
        let script = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../fixtures")
            .join(script);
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

fn git(dir: &Path, args: &[&str]) -> String {
    let out = Command::new("git")
        .arg("-C")
        .arg(dir)
        .args(args)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .env("GIT_CONFIG_NOSYSTEM", "1")
        .output()
        .unwrap();
    assert!(out.status.success(), "git {args:?}: {out:?}");
    String::from_utf8_lossy(&out.stdout).trim().to_string()
}

fn names(worktrees: &[Worktree]) -> Vec<&str> {
    let mut names: Vec<&str> = worktrees.iter().map(|w| w.name.as_str()).collect();
    names[1..].sort_unstable();
    names
}

fn named<'a>(worktrees: &'a [Worktree], name: &str) -> &'a Worktree {
    worktrees
        .iter()
        .find(|w| w.name == name)
        .unwrap_or_else(|| panic!("no worktree {name}"))
}

#[test]
fn utiliser_les_worktrees_ca_1_the_main_worktree_comes_first_then_each_linked_one() {
    let fx = Fixture::new();
    let found = read_worktrees(&fx.repo()).unwrap();
    assert_eq!(names(&found), ["repo", "slot-1", "slot-10", "slot-2"]);
    assert!(found[0].main && found[0].current && !found[0].missing);
    assert_eq!(found[0].path, fx.repo());
    assert_eq!(found[0].branch.as_deref(), Some("main"));

    let slot = named(&found, "slot-1");
    assert_eq!(slot.path, fx.slot("slot-1"));
    assert_eq!(slot.branch.as_deref(), Some("feature/profiles"));
    assert_eq!(
        slot.head.as_deref(),
        Some(git(&fx.repo(), &["rev-parse", "feature/profiles"]).as_str())
    );
    assert!(!slot.main && !slot.current && !slot.missing);

    let detached = named(&found, "slot-2");
    assert_eq!(detached.branch, None);
    assert_eq!(
        detached.head.as_deref(),
        Some(git(&fx.slot("slot-2"), &["rev-parse", "HEAD"]).as_str())
    );
}

#[test]
fn utiliser_les_worktrees_ca_1_the_same_list_is_read_from_a_linked_worktree() {
    let fx = Fixture::new();
    let found = read_worktrees(&fx.slot("slot-1")).unwrap();
    assert_eq!(names(&found), ["repo", "slot-1", "slot-10", "slot-2"]);
    assert_eq!(found[0].path, fx.repo());
    assert!(found[0].main && !found[0].current);
    let current: Vec<&str> = found
        .iter()
        .filter(|w| w.current)
        .map(|w| w.name.as_str())
        .collect();
    assert_eq!(current, ["slot-1"]);
    assert_eq!(main_worktree(&fx.slot("slot-1")), Some(fx.repo()));
    assert_eq!(main_worktree(&fx.repo()), Some(fx.repo()));
}

#[test]
fn utiliser_les_worktrees_ca_1_a_plain_repository_has_only_its_main_worktree() {
    let fx = Fixture::of("simple.sh");
    let found = read_worktrees(&fx.repo()).unwrap();
    assert_eq!(names(&found), ["repo"]);
    assert!(found[0].main && found[0].current);
}

#[test]
fn utiliser_les_worktrees_ca_1_a_bare_repository_lists_its_linked_worktrees_without_a_main_one() {
    let fx = Fixture::of("branches.sh");
    let bare = fx.0.join("repo-origin.git");
    git(
        &bare,
        &[
            "worktree",
            "add",
            "-q",
            fx.0.join("one").to_str().unwrap(),
            "main",
        ],
    );
    let found = read_worktrees(&fx.0.join("one")).unwrap();
    assert_eq!(names(&found), ["one"]);
    assert!(found[0].current && !found[0].main);
    assert_eq!(main_worktree(&fx.0.join("one")), None);
}

#[test]
fn utiliser_les_worktrees_ca_1_a_relative_gitdir_leads_to_the_folder() {
    let fx = Fixture::new();
    std::fs::write(
        fx.repo().join(".git/worktrees/slot-1/gitdir"),
        "../../../../repo-slots/slot-1/.git\n",
    )
    .unwrap();
    let found = read_worktrees(&fx.repo()).unwrap();
    assert_eq!(named(&found, "slot-1").path, fx.slot("slot-1"));
    assert!(!named(&found, "slot-1").missing);
}

#[test]
fn utiliser_les_worktrees_ca_3_the_commit_of_a_detached_worktree_is_in_the_graph() {
    let fx = Fixture::new();
    for dir in [fx.repo(), fx.slot("slot-1")] {
        let commits = read_commits(&dir, 100).unwrap();
        assert!(commits.iter().any(|c| c.summary == "Detached work"));
    }
    assert_eq!(
        head_commit(&fx.slot("slot-2")),
        Some(git(&fx.slot("slot-2"), &["rev-parse", "HEAD"]))
    );
}

#[test]
fn utiliser_les_worktrees_ca_9_a_missing_folder_is_still_listed_and_the_repository_still_reads() {
    let fx = Fixture::new();
    for slot in ["slot-1", "slot-2"] {
        std::fs::remove_dir_all(fx.slot(slot)).unwrap();
    }
    let found = read_worktrees(&fx.repo()).unwrap();
    assert!(named(&found, "slot-1").missing && named(&found, "slot-2").missing);
    assert!(!named(&found, "slot-10").missing);
    assert_eq!(
        named(&found, "slot-1").branch.as_deref(),
        Some("feature/profiles")
    );
    assert!(!read_commits(&fx.repo(), 100).unwrap().is_empty());
    assert!(!read_refs(&fx.repo()).unwrap().is_empty());
}

#[test]
fn utiliser_les_worktrees_ca_9_an_unreadable_worktree_entry_does_not_hide_the_repository() {
    let fx = Fixture::new();
    let entries = fx.repo().join(".git/worktrees");
    std::fs::write(entries.join("slot-1/HEAD"), "garbage\n").unwrap();
    std::fs::write(entries.join("slot-2/HEAD"), format!("{}\n", "1".repeat(40))).unwrap();
    let found = read_worktrees(&fx.repo()).unwrap();
    assert_eq!(names(&found).len(), 4);
    assert_eq!(named(&found, "slot-1").head, None);
    assert_eq!(named(&found, "slot-2").head, None);
    assert!(!read_commits(&fx.repo(), 100).unwrap().is_empty());
}

#[test]
fn utiliser_les_worktrees_ca_5_checking_out_an_occupied_branch_is_refused_and_moves_nothing() {
    let fx = Fixture::new();
    let before = git(&fx.repo(), &["for-each-ref"]);
    // La distante est sur un autre commit que la locale : sans garde, `switch -C` remettrait la locale dessus.
    for name in ["feature/profiles", "origin/feature/profiles"] {
        let error = checkout(&fx.repo(), name, FETCH_TIMEOUT).unwrap_err();
        assert_eq!(error, CheckoutError::InWorktree("slot-1".into()));
        assert_eq!(error.to_string(), "Checked out in worktree slot-1.");
    }
    assert_eq!(git(&fx.repo(), &["for-each-ref"]), before);
    assert_eq!(git(&fx.repo(), &["branch", "--show-current"]), "main");
    // La courante du worktree ouvert n'est pas « occupée » pour lui.
    assert!(checkout(&fx.slot("slot-1"), "feature/profiles", FETCH_TIMEOUT).is_ok());
}

#[test]
fn utiliser_les_worktrees_ca_6_deleting_an_occupied_branch_is_refused() {
    let fx = Fixture::new();
    let refused = BranchError::InWorktree("slot-10".into());
    assert_eq!(refused.to_string(), "Checked out in worktree slot-10.");
    assert_eq!(
        plan_delete_branch(&fx.repo(), "chore/ten").unwrap_err(),
        refused
    );
    assert_eq!(
        delete_branch(&fx.repo(), "chore/ten", FETCH_TIMEOUT).unwrap_err(),
        refused
    );
    // `main` est la courante du worktree principal : occupée, vue d'un worktree lié.
    assert_eq!(
        plan_delete_branch(&fx.slot("slot-1"), "main").unwrap_err(),
        BranchError::InWorktree("repo".into())
    );
    assert!(git(&fx.repo(), &["branch", "--list", "chore/ten"]).contains("chore/ten"));
}

#[test]
fn utiliser_les_worktrees_ca_4_commit_stash_fetch_and_push_work_in_a_linked_worktree() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    std::fs::write(slot.join("new.txt"), "new\n").unwrap();
    git(&slot, &["add", "new.txt"]);
    assert_eq!(read_working_tree(&slot).unwrap().staged.len(), 1);
    assert!(commit(&slot, "From the slot", "", false)
        .unwrap()
        .is_clean());
    assert_eq!(read_commits(&slot, 1).unwrap().len(), 1);
    assert_eq!(git(&slot, &["log", "-1", "--format=%s"]), "From the slot");

    std::fs::write(slot.join("new.txt"), "changed\n").unwrap();
    assert!(stash_push(&slot, None).unwrap().is_clean());
    // Les stashes sont communs à tous les worktrees : lus d'un worktree lié comme du principal.
    for dir in [&slot, &fx.repo()] {
        let refs = read_refs(dir).unwrap();
        assert_eq!(
            refs.iter()
                .filter(|r| r.kind == RefKind::Stash)
                .map(|r| r.name.as_str())
                .collect::<Vec<_>>(),
            ["stash@{0}"]
        );
    }
    assert_eq!(stash_pop(&slot, None).unwrap().unstaged.len(), 1);

    fetch_all(&slot, FETCH_TIMEOUT).unwrap();
    push(&slot, FETCH_TIMEOUT).unwrap();
    assert_eq!(
        git(&fx.repo(), &["rev-parse", "origin/feature/profiles"]),
        git(&slot, &["rev-parse", "HEAD"])
    );
    assert_eq!(git(&fx.repo(), &["branch", "--show-current"]), "main");
}

const EVENT: Duration = Duration::from_secs(5);

#[test]
fn utiliser_les_worktrees_ca_10_a_worktree_added_or_removed_at_the_terminal_is_reported() {
    let fx = Fixture::new();
    for open in [fx.repo(), fx.slot("slot-1")] {
        let (tx, rx) = mpsc::channel();
        read_working_tree_shown(&open).unwrap();
        let _watcher = WorkingTreeWatcher::start_with_events(
            &open,
            |_| {},
            || {},
            move || {
                let _ = tx.send(());
            },
        )
        .unwrap();
        let added = fx.slot("added");
        git(
            &fx.repo(),
            &["worktree", "add", "-q", "--detach", added.to_str().unwrap()],
        );
        rx.recv_timeout(EVENT)
            .expect("the new worktree is reported");
        assert!(read_worktrees(&open)
            .unwrap()
            .iter()
            .any(|w| w.name == "added"));
        // Une rafale peut être rapportée en deux fois : elle est vidée avant le geste suivant.
        let drain = || while rx.recv_timeout(Duration::from_millis(600)).is_ok() {};
        drain();
        git(&fx.repo(), &["worktree", "lock", added.to_str().unwrap()]);
        rx.recv_timeout(EVENT)
            .expect("the locked worktree is reported");
        drain();
        git(&fx.repo(), &["worktree", "unlock", added.to_str().unwrap()]);
        rx.recv_timeout(EVENT)
            .expect("the unlocked worktree is reported");
        drain();
        git(
            &fx.repo(),
            &["worktree", "remove", "--force", added.to_str().unwrap()],
        );
        rx.recv_timeout(EVENT)
            .expect("the removed worktree is reported");
    }
}

#[test]
fn utiliser_les_worktrees_ca_4_a_linked_worktree_is_watched_like_the_main_one() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    std::fs::write(slot.join("new.txt"), "new\n").unwrap();
    let (tx, trees) = mpsc::channel();
    let (config_tx, configs) = mpsc::channel();
    read_working_tree_shown(&slot).unwrap();
    let _watcher = WorkingTreeWatcher::start_with_config(
        &slot,
        move |tree| {
            let _ = tx.send(tree);
        },
        move || {
            let _ = config_tx.send(());
        },
    )
    .unwrap();
    // L'index du worktree et le `.git/config` partagé sont hors de son dossier.
    git(&slot, &["add", "new.txt"]);
    assert_eq!(trees.recv_timeout(EVENT).expect("staged").staged.len(), 1);
    git(&slot, &["config", "--local", "user.name", "Someone Else"]);
    configs
        .recv_timeout(EVENT)
        .expect("the shared config is reported");
}

#[test]
fn utiliser_les_worktrees_ca_10_the_open_worktree_removed_or_deleted_is_reported() {
    let fx = Fixture::new();
    for (name, by_git) in [("slot-10", true), ("slot-1", false)] {
        let open = fx.slot(name);
        let (tx, rx) = mpsc::channel();
        read_working_tree_shown(&open).unwrap();
        let _watcher = WorkingTreeWatcher::start_with_events(
            &open,
            |_| {},
            || {},
            move || {
                let _ = tx.send(());
            },
        )
        .unwrap();
        if by_git {
            git(
                &fx.repo(),
                &["worktree", "remove", "--force", open.to_str().unwrap()],
            );
        } else {
            std::fs::remove_dir_all(&open).unwrap();
        }
        rx.recv_timeout(EVENT)
            .unwrap_or_else(|_| panic!("{name}: the open worktree is gone, nothing is reported"));
    }
    // Vu du principal : retiré par Git, il n'est plus listé ; supprimé à la main, il l'est encore (CA-9).
    let left = read_worktrees(&fx.repo()).unwrap();
    assert!(left.iter().all(|w| w.name != "slot-10"));
    assert!(named(&left, "slot-1").missing);
}

/// `git worktree list` sans le worktree principal.
fn linked(repo: &Path) -> Vec<String> {
    git(repo, &["worktree", "list", "--porcelain"])
        .lines()
        .filter_map(|line| line.strip_prefix("worktree "))
        .skip(1)
        .map(|path| path.rsplit('/').next().unwrap().to_string())
        .collect()
}

#[test]
fn utiliser_les_worktrees_ca_13_deleting_a_worktree_removes_its_folder_and_its_entry_only() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    std::fs::write(fx.repo().join(".git/info/exclude"), "ignored.log\n").unwrap();
    std::fs::write(slot.join("ignored.log"), "x\n").unwrap();
    let refs = git(&fx.repo(), &["for-each-ref"]);
    delete_worktree(&fx.repo(), &slot).unwrap();
    assert!(!slot.exists());
    assert_eq!(linked(&fx.repo()), ["slot-10", "slot-2"]);
    assert_eq!(names(&read_worktrees(&fx.repo()).unwrap()).len(), 3);
    assert_eq!(git(&fx.repo(), &["for-each-ref"]), refs);
}

#[test]
fn utiliser_les_worktrees_ca_12_uncommitted_and_untracked_files_are_counted_once_then_deleted() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    let deletion = plan_delete_worktree(&fx.repo(), &slot).unwrap();
    assert_eq!(deletion.uncommitted, 0);
    assert_eq!(deletion.worktree.name, "slot-1");
    let tracked = git(&slot, &["ls-files"]);
    let tracked = tracked.lines().next().unwrap();
    // Indexé puis modifié de nouveau : un seul fichier.
    std::fs::write(slot.join(tracked), "staged\n").unwrap();
    git(&slot, &["add", tracked]);
    std::fs::write(slot.join(tracked), "again\n").unwrap();
    std::fs::create_dir(slot.join("new")).unwrap();
    std::fs::write(slot.join("new/a.txt"), "a\n").unwrap();
    std::fs::write(slot.join("new/b.txt"), "b\n").unwrap();
    let deletion = plan_delete_worktree(&fx.repo(), &slot).unwrap();
    assert_eq!(deletion.uncommitted, 3);
    assert!(slot.exists());
    delete_worktree(&fx.repo(), &slot).unwrap();
    assert!(!slot.exists());
}

#[test]
fn utiliser_les_worktrees_ca_12_a_nested_repository_counts_for_one() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    let count = || plan_delete_worktree(&fx.repo(), &slot).unwrap().uncommitted;
    // Avec un commit, dans un dossier non suivi, ses propres fichiers modifiés : une entrée, comme `git status`.
    let nested = slot.join("deps/nested");
    std::fs::create_dir_all(&nested).unwrap();
    git(&nested, &["init", "-q"]);
    std::fs::write(nested.join("a.txt"), "a\n").unwrap();
    git(&nested, &["add", "a.txt"]);
    git(
        &nested,
        &[
            "-c",
            "user.name=T",
            "-c",
            "user.email=t@example.org",
            "commit",
            "-q",
            "-m",
            "one",
        ],
    );
    std::fs::write(nested.join("b.txt"), "b\n").unwrap();
    assert_eq!(count(), 1);
    std::fs::write(slot.join("new.txt"), "n\n").unwrap();
    assert_eq!(count(), 2);
    // Ignoré, il part avec les fichiers ignorés, que la confirmation annonce toujours.
    std::fs::write(fx.repo().join(".git/info/exclude"), "deps/\n").unwrap();
    assert_eq!(count(), 1);
}

#[test]
fn utiliser_les_worktrees_ca_14_ca_16_the_plan_names_the_branch_and_its_commits_held_by_no_other() {
    let fx = Fixture::new();
    let plan = |name: &str| plan_delete_worktree(&fx.repo(), &fx.slot(name)).unwrap();
    // « Slot work » n'est que dans feature/profiles ; chore/ten est sur le commit de main.
    assert_eq!(plan("slot-1").branch.as_deref(), Some("feature/profiles"));
    assert_eq!(plan("slot-1").unmerged, 1);
    assert_eq!(plan("slot-10").branch.as_deref(), Some("chore/ten"));
    assert_eq!(plan("slot-10").unmerged, 0);
    // Une branche distante qui les porte suffit.
    git(&fx.slot("slot-1"), &["push", "-q", "origin", "HEAD"]);
    assert_eq!(plan("slot-1").unmerged, 0);
    assert_eq!(plan("slot-2").branch, None);
    assert_eq!(plan("slot-2").unmerged, 0);
}

#[test]
fn utiliser_les_worktrees_ca_17_main_current_locked_or_busy_worktrees_are_refused_and_kept() {
    let fx = Fixture::new();
    let (repo, slot) = (fx.repo(), fx.slot("slot-1"));
    let refused = |opened: &Path, target: &Path| {
        let error = plan_delete_worktree(opened, target).unwrap_err();
        assert_eq!(delete_worktree(opened, target).unwrap_err(), error);
        assert!(target.join(".git").exists());
        error.to_string()
    };
    assert_eq!(refused(&repo, &repo), "Main worktree cannot be deleted.");
    assert_eq!(refused(&slot, &repo), "Main worktree cannot be deleted.");
    assert_eq!(refused(&slot, &slot), "Current worktree cannot be deleted.");

    git(&repo, &["worktree", "lock", slot.to_str().unwrap()]);
    assert!(named(&read_worktrees(&repo).unwrap(), "slot-1").locked);
    assert_eq!(refused(&repo, &slot), "Worktree is locked.");
    git(&repo, &["worktree", "unlock", slot.to_str().unwrap()]);
    assert!(!named(&read_worktrees(&repo).unwrap(), "slot-1").locked);

    let own = PathBuf::from(git(&slot, &["rev-parse", "--absolute-git-dir"]));
    for marker in ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD"] {
        std::fs::write(own.join(marker), git(&repo, &["rev-parse", "HEAD"])).unwrap();
        assert!(named(&read_worktrees(&repo).unwrap(), "slot-1").operation);
        assert_eq!(refused(&repo, &slot), "Operation in progress.");
        std::fs::remove_file(own.join(marker)).unwrap();
    }
    std::fs::create_dir(own.join("rebase-merge")).unwrap();
    assert_eq!(refused(&repo, &slot), "Operation in progress.");
    std::fs::remove_dir(own.join("rebase-merge")).unwrap();
    assert!(!named(&read_worktrees(&repo).unwrap(), "slot-1").operation);

    let gone = fx.slot("unknown");
    assert!(matches!(
        delete_worktree(&repo, &gone),
        Err(DeleteWorktreeError::NotFound(_))
    ));
}

#[test]
fn utiliser_les_worktrees_ca_17_a_worktree_that_holds_another_one_is_refused() {
    let fx = Fixture::new();
    let inner = fx.slot("slot-1").join(".worktrees/inner");
    git(
        &fx.repo(),
        &["worktree", "add", "-q", "--detach", inner.to_str().unwrap()],
    );
    let error = delete_worktree(&fx.repo(), &fx.slot("slot-1")).unwrap_err();
    assert_eq!(
        error.to_string(),
        "Worktree slot-1 contains worktree inner."
    );
    assert!(inner.join(".git").exists());
    delete_worktree(&fx.repo(), &inner).unwrap();
    delete_worktree(&fx.repo(), &fx.slot("slot-1")).unwrap();
}

#[test]
fn utiliser_les_worktrees_ca_18_a_missing_folder_loses_its_entry_and_the_others_are_kept() {
    let fx = Fixture::new();
    for name in ["slot-1", "slot-2"] {
        std::fs::remove_dir_all(fx.slot(name)).unwrap();
    }
    let deletion = plan_delete_worktree(&fx.repo(), &fx.slot("slot-1")).unwrap();
    assert!(deletion.worktree.missing);
    assert_eq!(deletion.uncommitted, 0);
    assert_eq!(deletion.branch.as_deref(), Some("feature/profiles"));
    delete_worktree(&fx.repo(), &fx.slot("slot-1")).unwrap();
    // slot-2 a disparu aussi : son entrée n'est pas nettoyée au passage.
    assert_eq!(linked(&fx.repo()), ["slot-10", "slot-2"]);
    assert!(fx.slot("slot-10").join(".git").exists());
}

/// Git retire l'entrée même quand il n'a pas pu effacer tout le dossier.
#[cfg(unix)]
#[test]
fn utiliser_les_worktrees_ca_19_a_folder_that_could_not_be_fully_deleted_is_told_apart() {
    use std::os::unix::fs::PermissionsExt;
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    let locked = slot.join("ro");
    std::fs::create_dir(&locked).unwrap();
    std::fs::write(locked.join("kept.txt"), "k\n").unwrap();
    std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o555)).unwrap();
    let result = delete_worktree(&fx.repo(), &slot);
    std::fs::set_permissions(&locked, std::fs::Permissions::from_mode(0o755)).unwrap();
    match result {
        Err(DeleteWorktreeError::FolderLeft { output }) => {
            assert!(output.contains("failed to delete"), "{output}")
        }
        other => panic!("{other:?}"),
    }
    assert!(locked.join("kept.txt").exists());
    assert_eq!(linked(&fx.repo()), ["slot-10", "slot-2"]);
}

#[test]
fn utiliser_les_worktrees_ca_19_a_refusal_of_git_gives_its_raw_output() {
    let fx = Fixture::new();
    let slot = fx.slot("slot-1");
    // Un `.git` qui ne mène plus à l'entrée : Git refuse de supprimer ce dossier.
    std::fs::write(slot.join(".git"), "gitdir: /nowhere\n").unwrap();
    match delete_worktree(&fx.repo(), &slot) {
        Err(DeleteWorktreeError::Failed { output }) => {
            assert!(output.contains("validation failed"), "{output}")
        }
        other => panic!("{other:?}"),
    }
    assert!(slot.exists());
    assert_eq!(linked(&fx.repo()), ["slot-1", "slot-10", "slot-2"]);
}
