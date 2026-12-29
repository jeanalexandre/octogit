//! Worktrees (utiliser-les-worktrees) : profil du dépôt principal, Recent et relancement, gestes dans un worktree lié.
//! Dépôts de `fixtures/worktrees.sh`.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_app::attach::{
    choose_profile, current_mismatch, ensure_conform, has_manual_profile, reset_to_rules,
    OriginView,
};
use octogit_app::fetch::{fetch_all_repository, push_repository};
use octogit_app::launch::{graph_view, launch_state_in, LaunchState, RepositoryView};
use octogit_app::open::{
    open_repository_in, open_worktree_in, read_repository, recent_repositories_in, OpenError,
};
use octogit_app::profiles::ProfileView;
use octogit_app::propagate::{attached_repositories, save_and_propagate};
use octogit_app::working_tree::{commit_checked, pop_stash, stash_changes, working_tree};
use octogit_app::worktree::{
    delete_worktree, plan_delete_worktree, DeleteWorktreePlanView, DeletedWorktreeView,
};
use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

struct Sandbox {
    root: PathBuf,
    home: PathBuf,
    store: Store,
}

impl Sandbox {
    /// Dépôt `~/Dev/app` et ses worktrees `~/Dev/app-slots/…`. Work a une règle sur le dépôt principal seul, Perso sur
    /// le dossier des worktrees : le chemin d'un worktree correspond donc à la règle d'un autre profil.
    fn new(name: &str) -> Self {
        let root = std::env::temp_dir().join(format!(
            "octogit-app-worktree-{}-{name}",
            std::process::id()
        ));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        let root = root.canonicalize().unwrap();
        let home = root.join("home");
        fs::create_dir_all(home.join(".ssh")).unwrap();
        let store = Store::new(root.join("data"));
        let sb = Sandbox { root, home, store };
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/worktrees.sh");
        assert!(Command::new("sh")
            .arg(script)
            .arg(sb.main())
            .status()
            .unwrap()
            .success());
        git(&sb.main(), &["config", "--local", "--unset", "user.name"]);
        git(&sb.main(), &["config", "--local", "--unset", "user.email"]);
        sb.store
            .set_profiles(&[
                profile("p1", "Work", "~/Dev/app"),
                profile("p2", "Perso", "~/Dev/app-slots/**"),
            ])
            .unwrap();
        sb
    }

    fn main(&self) -> PathBuf {
        self.home.join("Dev/app")
    }

    fn slot(&self, name: &str) -> PathBuf {
        self.home.join("Dev/app-slots").join(name)
    }

    fn open(&self, path: &Path, now: u64) -> RepositoryView {
        open_repository_in(&self.store, path, now, &self.home).unwrap()
    }

    fn open_worktree(&self, path: &Path, now: u64) -> RepositoryView {
        open_worktree_in(&self.store, path, now, &self.home).unwrap()
    }

    /// Confirmation de « Delete worktree » pour `target`, le principal étant ouvert.
    fn plan(&self, target: &Path) -> DeleteWorktreePlanView {
        plan_delete_worktree(
            &self.store,
            &self.home,
            &self.main(),
            &target.to_string_lossy(),
        )
        .unwrap()
    }

    /// Confirme la suppression de `target`, la case dans l'état `with_branch`.
    fn delete(&self, target: &Path, with_branch: bool) -> Result<DeletedWorktreeView, String> {
        let plan = self.plan(target);
        delete_worktree(
            &self.store,
            &self.home,
            &self.main(),
            &plan.path,
            plan.branch.as_deref(),
            with_branch,
        )
    }

    fn has_branch(&self, name: &str) -> bool {
        !git(&self.main(), &["branch", "--list", name]).is_empty()
    }

    fn recent(&self) -> Vec<PathBuf> {
        self.store
            .recent_repositories()
            .into_iter()
            .map(|r| r.path)
            .collect()
    }
}

impl Drop for Sandbox {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn profile(id: &str, name: &str, pattern: &str) -> Profile {
    Profile {
        id: id.into(),
        name: name.into(),
        color: 2,
        user_name: format!("{name} User"),
        user_email: format!("{id}@example.org"),
        sign_commits: false,
        ssh_key_path: "~/.ssh/id_test".into(),
        delete_worktree_branch: true,
        rules: vec![MatchingRule {
            kind: RuleKind::Path,
            pattern: pattern.into(),
        }],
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
    assert!(out.status.success(), "git {args:?}: {out:?}");
    String::from_utf8_lossy(&out.stdout).trim().to_string()
}

fn badge(view: &RepositoryView) -> (&str, bool) {
    let badge = view.profile.as_ref().expect("a profile");
    (badge.name.as_str(), badge.conform)
}

#[test]
fn utiliser_les_worktrees_ca_7_a_worktree_has_the_profile_of_its_main_repository() {
    let sb = Sandbox::new("profile");
    // Première ouverture du dépôt, par « Open folder… » sur le worktree : l'identité écrite est celle de Work.
    let opened = sb.open(&sb.slot("slot-1"), 1);
    assert_eq!(badge(&opened), ("Work", true));
    assert!(opened.mismatch.is_none());
    let config = fs::read(sb.main().join(".git/config")).unwrap();
    assert_eq!(
        git(&sb.main(), &["config", "--local", "user.email"]),
        "p1@example.org"
    );

    // « Open worktree », puis retour au principal : même profil, rien de réécrit.
    assert_eq!(
        badge(&sb.open_worktree(&sb.slot("slot-2"), 2)),
        ("Work", true)
    );
    assert_eq!(badge(&sb.open_worktree(&sb.main(), 3)), ("Work", true));
    assert!(current_mismatch(&sb.store, &sb.slot("slot-1"), &sb.home).is_none());
    assert_eq!(fs::read(sb.main().join(".git/config")).unwrap(), config);

    // Le badge de Recent aussi.
    let recent = recent_repositories_in(&sb.store, &sb.home);
    assert!(recent
        .iter()
        .all(|r| r.profile.as_ref().is_some_and(|p| p.name == "Work")));
}

#[test]
fn utiliser_les_worktrees_ca_7_a_profile_chosen_in_a_worktree_is_the_one_of_the_whole_repository() {
    let sb = Sandbox::new("choose");
    sb.open(&sb.main(), 1);
    let slot = sb.slot("slot-1");
    let chosen = choose_profile(&sb.store, &slot, "p2", &sb.home).unwrap();
    assert!(chosen.manual);
    assert_eq!(chosen.profile.unwrap().name, "Perso");
    for path in [sb.main(), sb.slot("slot-1"), sb.slot("slot-2")] {
        assert!(has_manual_profile(&sb.store, &path));
        let mismatch = current_mismatch(&sb.store, &path, &sb.home).unwrap();
        assert_eq!(mismatch.profile_name, "Perso");
        assert_eq!(mismatch.origin, OriginView::Manual);
    }
    reset_to_rules(&sb.store, &sb.slot("slot-2"), &sb.home).unwrap();
    assert!(!has_manual_profile(&sb.store, &sb.main()));
    assert_eq!(badge(&sb.open_worktree(&slot, 2)), ("Work", true));
}

#[test]
fn utiliser_les_worktrees_ca_10_a_worktree_that_is_gone_has_no_identity_mismatch() {
    let sb = Sandbox::new("gone");
    sb.open(&sb.main(), 1);
    // Retiré par Git, puis supprimé à la main : l'identité du dépôt n'a pas changé.
    let (removed, deleted) = (sb.slot("slot-10"), sb.slot("slot-1"));
    git(
        &sb.main(),
        &["worktree", "remove", removed.to_str().unwrap()],
    );
    fs::remove_dir_all(&deleted).unwrap();
    for gone in [removed, deleted] {
        assert_eq!(current_mismatch(&sb.store, &gone, &sb.home), None);
        // Rien ne s'y écrit pour autant : la garde des commits refuse toujours.
        assert!(ensure_conform(&sb.store, &gone, &sb.home).is_err());
    }
}

#[test]
fn utiliser_les_worktrees_ca_7_a_modified_profile_rewrites_a_repository_and_its_worktree_once() {
    let sb = Sandbox::new("propagate");
    sb.open(&sb.main(), 1);
    sb.open(&sb.slot("slot-1"), 2);
    assert_eq!(attached_repositories(&sb.store, "p1", &sb.home).len(), 1);
    let mut work: ProfileView = sb.store.profiles()[0].clone().into();
    work.user_email = "new@example.org".into();
    let saved = save_and_propagate(&sb.store, work, &sb.home).unwrap();
    assert!(saved.not_updated.is_empty() && saved.failed.is_empty());
    assert_eq!(
        git(&sb.main(), &["config", "--local", "user.email"]),
        "new@example.org"
    );
}

#[test]
fn utiliser_les_worktrees_ca_8_a_worktree_stays_out_of_recent_and_the_main_repository_reopens() {
    let sb = Sandbox::new("recent");
    sb.open(&sb.main(), 1);
    let view = sb.open_worktree(&sb.slot("slot-1"), 2);
    assert_eq!(view.path, sb.slot("slot-1").to_string_lossy());
    assert_eq!(sb.recent(), [sb.main()]);
    read_repository(&sb.store, &sb.slot("slot-1")).unwrap();
    assert_eq!(sb.recent(), [sb.main()]);
    match launch_state_in(&sb.store, &sb.home) {
        LaunchState::History { repository } => {
            assert_eq!(repository.path, sb.main().to_string_lossy());
        }
        other => panic!("expected History, got {other:?}"),
    }
}

#[test]
fn utiliser_les_worktrees_ca_8_the_main_repository_reopens_even_from_a_worktree_opened_as_a_folder()
{
    let sb = Sandbox::new("folder");
    sb.open(&sb.slot("slot-1"), 1);
    sb.open_worktree(&sb.slot("slot-2"), 2);
    assert_eq!(sb.recent(), [sb.main(), sb.slot("slot-1")]);
}

#[cfg(unix)]
#[test]
fn utiliser_les_worktrees_ca_8_a_repository_opened_through_a_link_keeps_its_recent_entry_and_profile(
) {
    let sb = Sandbox::new("link");
    let link = sb.root.join("link");
    std::os::unix::fs::symlink(sb.main(), &link).unwrap();
    sb.open(&link, 1);
    choose_profile(&sb.store, &link, "p2", &sb.home).unwrap();
    assert!(has_manual_profile(&sb.store, &sb.slot("slot-1")));
    sb.open_worktree(&sb.slot("slot-1"), 2);
    // Le chemin réel, que Git a écrit, ramène à l'entrée connue.
    let back = sb.open_worktree(&sb.main(), 3);
    assert_eq!(back.path, link.to_string_lossy());
    assert_eq!(sb.recent(), [link]);
}

#[test]
fn utiliser_les_worktrees_ca_9_a_missing_worktree_does_not_open_and_nothing_is_written() {
    let sb = Sandbox::new("missing");
    sb.open(&sb.main(), 1);
    fs::remove_dir_all(sb.slot("slot-1")).unwrap();
    let before = fs::read(sb.root.join("data/repositories.json")).unwrap();
    assert_eq!(
        open_worktree_in(&sb.store, &sb.slot("slot-1"), 2, &sb.home).unwrap_err(),
        OpenError::RepositoryNotFound {
            path: sb.slot("slot-1").to_string_lossy().into_owned()
        }
    );
    assert_eq!(
        fs::read(sb.root.join("data/repositories.json")).unwrap(),
        before
    );
    let view = sb.open(&sb.main(), 3);
    let missing: Vec<&str> = view
        .worktrees
        .iter()
        .filter(|w| w.missing)
        .map(|w| w.name.as_str())
        .collect();
    assert_eq!(missing, ["slot-1"]);
}

#[test]
fn utiliser_les_worktrees_ca_4_commit_stash_fetch_and_push_work_in_a_worktree() {
    let sb = Sandbox::new("gestures");
    sb.open(&sb.main(), 1);
    let slot = sb.slot("slot-1");
    sb.open_worktree(&slot, 2);
    // Le commit de la fixture porte une autre identité que Work : la branche distante l'a déjà.
    git(&slot, &["push", "-q"]);
    fs::write(slot.join("new.txt"), "new\n").unwrap();
    git(&slot, &["add", "new.txt"]);
    let done = commit_checked(&sb.store, &sb.home, &slot, "From the slot", "", false).unwrap();
    assert!(done.tree.staged.is_empty());
    assert_eq!(
        git(&slot, &["log", "-1", "--format=%s %ae"]),
        "From the slot p1@example.org"
    );
    fs::write(slot.join("new.txt"), "changed\n").unwrap();
    assert!(stash_changes(&slot, None).unwrap().tree.unstaged.is_empty());
    assert_eq!(pop_stash(&slot, None).unwrap().tree.unstaged.len(), 1);
    // Le worktree principal n'a rien reçu de ces gestes.
    assert!(working_tree(&sb.main()).unwrap().unstaged.is_empty());
    fetch_all_repository(&slot).unwrap();
    let pushed = push_repository(&sb.store, &sb.home, &slot).unwrap();
    let branch = pushed.refs.iter().find(|r| r.current).unwrap();
    assert_eq!(
        (branch.name.as_str(), branch.ahead),
        ("feature/profiles", 0)
    );
}

#[test]
fn utiliser_les_worktrees_ca_4_the_wip_of_a_detached_worktree_reserves_the_lane_of_its_commit() {
    let sb = Sandbox::new("detached");
    // « Main work » a « Merge » au-dessus de lui dans sa lane : la ligne WIP la lui réserve.
    let slot = sb.slot("slot-2");
    git(&slot, &["checkout", "-q", "--detach", "main~1"]);
    let at = git(&slot, &["rev-parse", "HEAD"]);
    let clean = graph_view(&slot, false).unwrap();
    let wip = graph_view(&slot, true).unwrap();
    let index = wip.iter().position(|c| c.id == at).unwrap();
    let lane = wip[index].lane;
    assert_eq!(lane, clean[index].lane);
    assert!(clean[..index].iter().any(|c| c.lane == lane));
    assert!(wip[..index].iter().all(|c| c.lane != lane));
}

#[test]
fn utiliser_les_worktrees_ca_13_ca_14_the_branch_goes_with_its_worktree_only_when_asked() {
    let sb = Sandbox::new("delete-branch");
    sb.open(&sb.main(), 1);
    let plan = sb.plan(&sb.slot("slot-1"));
    assert_eq!(plan.name, "slot-1");
    assert_eq!(plan.path, sb.slot("slot-1").to_string_lossy());
    assert_eq!(plan.branch.as_deref(), Some("feature/profiles"));
    assert_eq!((plan.unmerged, plan.uncommitted), (1, 0));
    assert!(plan.delete_branch && !plan.missing);
    // Lire la confirmation ne change rien.
    assert!(sb.slot("slot-1").exists() && sb.has_branch("feature/profiles"));

    let deleted = sb.delete(&sb.slot("slot-1"), true).unwrap();
    assert_eq!(deleted.branch_error, None);
    assert!(!sb.slot("slot-1").exists());
    assert!(!sb.has_branch("feature/profiles"));
    let names: Vec<&str> = deleted
        .repository
        .worktrees
        .iter()
        .map(|w| w.name.as_str())
        .collect();
    assert!(!names.contains(&"slot-1") && names.contains(&"slot-10"));
    assert!(!deleted
        .repository
        .refs
        .iter()
        .any(|r| r.name == "feature/profiles"));
    // La branche sur `origin` n'est jamais touchée.
    let origin = PathBuf::from(format!("{}-origin.git", sb.main().display()));
    assert!(!git(&origin, &["branch", "--list", "feature/profiles"]).is_empty());
    assert!(!git(
        &sb.main(),
        &["branch", "-r", "--list", "origin/feature/profiles"]
    )
    .is_empty());

    sb.delete(&sb.slot("slot-10"), false).unwrap();
    assert!(!sb.slot("slot-10").exists() && sb.has_branch("chore/ten"));

    // HEAD détachée : pas de case.
    assert_eq!(sb.plan(&sb.slot("slot-2")).branch, None);
    let deleted = sb.delete(&sb.slot("slot-2"), true).unwrap();
    assert_eq!(deleted.branch_error, None);
}

#[test]
fn utiliser_les_worktrees_ca_15_the_box_is_remembered_by_the_profile_of_the_repository() {
    let sb = Sandbox::new("delete-memory");
    let checked = || {
        let store = Store::new(sb.store.dir());
        plan_delete_worktree(
            &store,
            &sb.home,
            &sb.main(),
            &sb.slot("slot-10").to_string_lossy(),
        )
        .unwrap()
        .delete_branch
    };
    let stored = || -> Vec<bool> {
        sb.store
            .profiles()
            .iter()
            .map(|p| p.delete_worktree_branch)
            .collect()
    };
    assert!(checked());
    // Sans case (HEAD détachée), rien n'est mémorisé.
    sb.delete(&sb.slot("slot-2"), false).unwrap();
    assert_eq!(stored(), [true, true]);

    // Confirmée décochée : reprise à la suivante, y compris après relance, dans Work seulement.
    sb.delete(&sb.slot("slot-1"), false).unwrap();
    assert!(!checked());
    assert_eq!(stored(), [false, true]);

    // Enregistrer le profil dans `ProfileSettings` ne la remet pas à cochée.
    let mut edited: ProfileView = sb.store.profiles()[0].clone().into();
    edited.name = "Work 2".into();
    save_and_propagate(&sb.store, edited, &sb.home).unwrap();
    assert_eq!(stored(), [false, true]);

    // L'autre profil garde son propre choix.
    choose_profile(&sb.store, &sb.main(), "p2", &sb.home).unwrap();
    assert!(checked());

    // « No profile » : toujours cochée, rien n'est mémorisé.
    sb.store.set_manual_profile(&sb.main(), None).unwrap();
    let mut profiles = sb.store.profiles();
    profiles[0].rules.clear();
    sb.store.set_profiles(&profiles).unwrap();
    assert!(checked());
    sb.delete(&sb.slot("slot-10"), false).unwrap();
    assert_eq!(stored(), [false, true]);
}

#[test]
fn utiliser_les_worktrees_ca_19_the_branch_is_kept_when_the_worktree_is_not_deleted() {
    let sb = Sandbox::new("delete-refused");
    let slot = sb.slot("slot-1");
    let plan = sb.plan(&slot);
    fs::write(slot.join(".git"), "gitdir: /nowhere\n").unwrap();
    let error = delete_worktree(
        &sb.store,
        &sb.home,
        &sb.main(),
        &plan.path,
        plan.branch.as_deref(),
        true,
    )
    .unwrap_err();
    // Une ligne, puis la sortie de Git (« Details »).
    let (message, details) = error.split_once('\n').expect("raw output");
    assert!(message.starts_with("The worktree could not be deleted: "));
    assert!(details.contains("validation failed"), "{details}");
    assert!(sb.has_branch("feature/profiles") && slot.exists());
}

#[cfg(unix)]
#[test]
fn utiliser_les_worktrees_ca_19_a_folder_left_on_disk_is_named_with_the_branch_that_was_kept() {
    use std::os::unix::fs::PermissionsExt;
    let sb = Sandbox::new("delete-folder-left");
    // La case cochée, la branche gardée est nommée ; décochée ou sans case, rien n'était à en attendre.
    for (name, with_branch, kept) in [
        ("slot-1", true, " Branch feature/profiles was kept."),
        ("slot-10", false, ""),
        ("slot-2", true, ""),
    ] {
        let slot = sb.slot(name);
        let locked = slot.join("ro");
        fs::create_dir(&locked).unwrap();
        fs::write(locked.join("kept.txt"), "k\n").unwrap();
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o555)).unwrap();
        let result = sb.delete(&slot, with_branch);
        fs::set_permissions(&locked, fs::Permissions::from_mode(0o755)).unwrap();
        let error = result.unwrap_err();
        let (message, details) = error.split_once('\n').expect("raw output");
        assert_eq!(
            message,
            format!(
                "Worktree {name} was removed, but its folder could not be fully deleted. Delete it by hand: {}.{kept}",
                slot.display()
            )
        );
        assert!(details.contains("failed to delete"), "{details}");
        assert!(locked.join("kept.txt").exists());
        assert!(!git(&sb.main(), &["worktree", "list"]).contains(&format!("{name} ")));
    }
    assert!(sb.has_branch("feature/profiles") && sb.has_branch("chore/ten"));
}

#[test]
fn utiliser_les_worktrees_ca_19_a_branch_that_could_not_be_deleted_is_named() {
    let sb = Sandbox::new("delete-branch-refused");
    let lock = sb.main().join(".git/refs/heads/feature/profiles.lock");
    fs::write(&lock, "").unwrap();
    let deleted = sb.delete(&sb.slot("slot-1"), true).unwrap();
    assert!(!sb.slot("slot-1").exists() && sb.has_branch("feature/profiles"));
    let error = deleted.branch_error.expect("the branch was kept");
    let (message, details) = error.split_once('\n').expect("raw output");
    assert!(
        message.starts_with(
            "Worktree slot-1 was deleted, but branch feature/profiles could not be deleted: "
        ),
        "{message}"
    );
    assert!(details.contains("feature/profiles.lock"), "{details}");
}

#[test]
fn utiliser_les_worktrees_ca_17_an_operation_in_the_open_worktree_refuses_the_deletion() {
    let sb = Sandbox::new("delete-operation");
    let plan = sb.plan(&sb.slot("slot-1"));
    let head = git(&sb.main(), &["rev-parse", "HEAD"]);
    fs::write(sb.main().join(".git/MERGE_HEAD"), head).unwrap();
    let error = delete_worktree(&sb.store, &sb.home, &sb.main(), &plan.path, None, false);
    assert_eq!(error.unwrap_err(), "Operation in progress.");
    assert!(sb.slot("slot-1").exists());
}
