//! Réseau coupé et publication vers un remote choisi (S-55 : `explorer-l-historique` CA-5, `synchroniser` CA-14).

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_app::attach::overwrite_identity;
use octogit_app::fetch::{
    fetch_all_repository, fetch_repository, force_push_check, force_push_repository,
    pull_repository, push_remote_choices, push_repository, push_repository_to, push_tag_repository,
    FetchFailureView,
};
use octogit_app::open::open_repository_in;
use octogit_identity::{MatchingRule, Profile, RuleKind};
use octogit_store::Store;

struct Sandbox {
    root: PathBuf,
    home: PathBuf,
    store: Store,
}

fn profile(user_name: &str, email: &str) -> Profile {
    Profile {
        id: "p1".into(),
        name: "Work".into(),
        color: 2,
        user_name: user_name.into(),
        user_email: email.into(),
        sign_commits: false,
        ssh_key_path: "~/.ssh/id_work".into(),
        delete_worktree_branch: true,
        rules: vec![MatchingRule {
            kind: RuleKind::Path,
            pattern: "~/Dev/work/**".into(),
        }],
    }
}

impl Sandbox {
    fn new(name: &str) -> Self {
        let root =
            std::env::temp_dir().join(format!("octogit-netrobust-{}-{name}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let home = root.join("home");
        fs::create_dir_all(home.join(".ssh")).unwrap();
        fs::write(home.join(".ssh/id_work.pub"), "ssh-ed25519 AAAAwork work\n").unwrap();
        let store = Store::new(root.join("data"));
        Sandbox { root, home, store }
    }

    /// Dépôt `scenario` de `fixtures/<script>` sous `~/Dev/work/app`.
    fn repo_from(&self, script: &str, scenario: &str) -> PathBuf {
        let path = self.home.join("Dev/work/app");
        let script = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../fixtures")
            .join(script);
        assert!(Command::new("sh")
            .arg(script)
            .arg(&path)
            .arg(scenario)
            .status()
            .unwrap()
            .success());
        path
    }

    /// Dépôt `other-remote` de `push.sh`, rattaché à Work et conforme (`user_name`, `email` : l'identité du profil).
    fn pushable(&self, user_name: &str, email: &str) -> PathBuf {
        let path = self.repo_from("push.sh", "other-remote");
        self.store
            .set_profiles(&[profile(user_name, email)])
            .unwrap();
        open_repository_in(&self.store, &path, 1, &self.home).unwrap();
        overwrite_identity(&self.store, &path, &self.home).unwrap();
        path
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

/// `origin` en URL SSH et un `ssh` qui répond comme une machine hors ligne ; rend le dépôt prêt.
fn offline_repo(sb: &Sandbox, message: &str) -> PathBuf {
    let repo = sb.repo_from("refs.sh", "");
    point_origin_at_ssh(sb, &repo, message);
    repo
}

/// Dépôt `ahead` de `push.sh` rattaché à Work et conforme (son `core.sshCommand` reste celui du profil, que le garde
/// d'identité exige), dont `origin` est une URL SSH : la réponse vient du faux `ssh` de `fake_ssh`.
fn offline_pushable(sb: &Sandbox) -> PathBuf {
    let repo = sb.repo_from("push.sh", "ahead");
    sb.store
        .set_profiles(&[profile("Alice Martin", "alice@example.com")])
        .unwrap();
    open_repository_in(&sb.store, &repo, 1, &sb.home).unwrap();
    overwrite_identity(&sb.store, &repo, &sb.home).unwrap();
    git(
        &repo,
        &[
            "config",
            "remote.origin.url",
            "ssh://git@example.invalid/x.git",
        ],
    );
    repo
}

/// Faux `ssh` de `fixtures/fake-ssh` en tête du `PATH`, en `mode` (`offline`, `denied`). Variables d'environnement
/// du processus : la garde rendue sérialise les tests qui s'en servent et, à sa destruction, rétablit les
/// variables d'origine (les autres tests n'héritent pas du faux `ssh`).
struct FakeSsh {
    saved: [(&'static str, Option<std::ffi::OsString>); 3],
    _lock: std::sync::MutexGuard<'static, ()>,
}

impl Drop for FakeSsh {
    fn drop(&mut self) {
        for (name, value) in &self.saved {
            match value {
                Some(v) => std::env::set_var(name, v),
                None => std::env::remove_var(name),
            }
        }
    }
}

fn fake_ssh(sb: &Sandbox, mode: &str) -> FakeSsh {
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let lock = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let saved = ["PATH", "FAKE_SSH_MODE", "FAKE_SSH_LOG"].map(|n| (n, std::env::var_os(n)));
    let fake = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/fake-ssh");
    let mut paths = vec![fake.clone()];
    paths.extend(
        std::env::split_paths(&std::env::var_os("PATH").unwrap_or_default()).filter(|p| *p != fake),
    );
    let guard = FakeSsh { saved, _lock: lock };
    std::env::set_var("PATH", std::env::join_paths(paths).unwrap());
    std::env::set_var("FAKE_SSH_MODE", mode);
    std::env::set_var("FAKE_SSH_LOG", sb.root.join("ssh.log"));
    guard
}

fn point_origin_at_ssh(sb: &Sandbox, repo: &Path, message: &str) {
    let ssh = sb.root.join("offline-ssh.sh");
    fs::write(&ssh, format!("#!/bin/sh\necho '{message}' >&2\nexit 255\n")).unwrap();
    #[cfg(unix)]
    fs::set_permissions(&ssh, std::os::unix::fs::PermissionsExt::from_mode(0o755)).unwrap();
    git(
        repo,
        &[
            "config",
            "remote.origin.url",
            "ssh://git@example.invalid/x.git",
        ],
    );
    git(repo, &["config", "core.sshCommand", ssh.to_str().unwrap()]);
}

const NO_HOST: &str =
    "ssh: Could not resolve hostname example.invalid: nodename nor servname provided, or not known";
const DENIED: &str = "git@github.com: Permission denied (publickey).";

fn is_offline(view: &FetchFailureView) -> bool {
    matches!(view, FetchFailureView::Offline { .. })
}

#[test]
fn synchroniser_ca_20_a_pull_on_an_unreachable_origin_is_offline_with_its_raw_output_and_changes_nothing(
) {
    let sb = Sandbox::new("pull-offline");
    // `refs.sh` : develop a divergé de origin/develop ; sans réseau, ce n'est pas une divergence mais la coupure.
    let repo = offline_repo(&sb, NO_HOST);
    let before = state(&repo);

    for rebase in [false, true] {
        let error = pull_repository(&repo, rebase).map(|_| ()).unwrap_err();
        assert!(is_offline(&error), "rebase={rebase}: {error:?}");
        let message = error.message();
        let (line, raw) = message.split_once('\n').expect("a raw output follows");
        assert!(line.starts_with("Pull failed: "), "{line}");
        assert!(raw.contains("Could not resolve hostname"), "{raw}");
    }

    assert_eq!(state(&repo), before);
}

#[test]
fn synchroniser_ca_20_a_pull_refused_by_the_key_is_a_failure_not_offline() {
    let sb = Sandbox::new("pull-denied");
    // `push.sh ahead` : en avance de 2, en retard de 0 (pas de divergence qui masquerait le refus de clé).
    let repo = sb.repo_from("push.sh", "ahead");
    point_origin_at_ssh(&sb, &repo, DENIED);

    let error = pull_repository(&repo, false).map(|_| ()).unwrap_err();

    assert!(!is_offline(&error), "{error:?}");
    assert!(error.message().contains("Permission denied (publickey)."));
}

#[test]
fn synchroniser_ca_20_an_octogit_pull_refusal_stays_a_failure_with_its_message() {
    let sb = Sandbox::new("pull-refusal");
    let repo = sb.repo_from("push.sh", "diverged");
    let diverged = pull_repository(&repo, false).map(|_| ()).unwrap_err();
    assert!(
        matches!(&diverged, FetchFailureView::Failed { message } if message.starts_with("Branch has diverged")),
        "{diverged:?}"
    );

    fs::write(repo.join("file.txt"), "dirty\n").unwrap();
    git(&repo, &["add", "file.txt"]);
    let dirty = pull_repository(&repo, false).map(|_| ()).unwrap_err();
    assert_eq!(
        dirty,
        FetchFailureView::Failed {
            message: "Commit or stash your changes before pulling.".to_string()
        }
    );
}

#[test]
fn synchroniser_ca_20_push_force_push_and_push_tag_on_an_unreachable_origin_are_offline_and_change_nothing(
) {
    let sb = Sandbox::new("push-offline");
    let repo = offline_pushable(&sb);
    let _ssh = fake_ssh(&sb, "offline");
    git(&repo, &["tag", "v9.0.0"]);
    let expected = git(&repo, &["rev-parse", "refs/remotes/origin/develop"]);
    let before = state(&repo);

    let push = push_repository(&sb.store, &sb.home, &repo)
        .map(|_| ())
        .unwrap_err();
    assert!(is_offline(&push), "{push:?}");
    let message = push.message();
    let (line, raw) = message.split_once('\n').expect("a raw output follows");
    assert!(line.starts_with("Push failed: "), "{line}");
    assert!(raw.contains("Could not resolve hostname"), "{raw}");

    let force = force_push_repository(&sb.store, &sb.home, &repo, &expected)
        .map(|_| ())
        .unwrap_err();
    assert!(is_offline(&force), "{force:?}");
    let message = force.message();
    let (line, raw) = message.split_once('\n').expect("a raw output follows");
    assert!(line.starts_with("Force push failed: "), "{line}");
    assert!(raw.contains("Could not resolve hostname"), "{raw}");
    let tag = push_tag_repository(&sb.store, &sb.home, &repo, "v9.0.0")
        .map(|_| ())
        .unwrap_err();
    assert!(is_offline(&tag), "{tag:?}");

    assert_eq!(state(&repo), before);
}

#[test]
fn synchroniser_ca_20_push_force_push_and_push_tag_refused_by_the_key_are_failures_not_offline() {
    let sb = Sandbox::new("push-denied");
    let repo = offline_pushable(&sb);
    let _ssh = fake_ssh(&sb, "denied");
    git(&repo, &["tag", "v9.0.0"]);
    let expected = git(&repo, &["rev-parse", "refs/remotes/origin/develop"]);

    let push = push_repository(&sb.store, &sb.home, &repo)
        .map(|_| ())
        .unwrap_err();
    assert!(!is_offline(&push), "{push:?}");
    assert!(push.message().contains("Permission denied (publickey)."));
    let force = force_push_repository(&sb.store, &sb.home, &repo, &expected)
        .map(|_| ())
        .unwrap_err();
    assert!(!is_offline(&force), "{force:?}");
    let message = force.message();
    let (line, raw) = message.split_once('\n').expect("a raw output follows");
    assert!(line.starts_with("Force push failed: "), "{line}");
    assert!(raw.contains("Permission denied (publickey)."), "{raw}");
    let tag = push_tag_repository(&sb.store, &sb.home, &repo, "v9.0.0")
        .map(|_| ())
        .unwrap_err();
    assert!(!is_offline(&tag), "{tag:?}");
}

#[test]
fn synchroniser_ca_16_the_check_gives_the_lease_the_local_head_and_the_number_of_overwritten_commits(
) {
    let sb = Sandbox::new("force-check");
    let repo = sb.repo_from("force-push.sh", "squash");

    let view = force_push_check(&repo).expect("a rewrite");

    assert_eq!(view.branch, "develop");
    assert_eq!(view.upstream, "origin/develop");
    assert_eq!(view.count, 2);
    assert_eq!(view.head, git(&repo, &["rev-parse", "HEAD"]));
    assert_eq!(
        view.expected,
        git(&repo, &["rev-parse", "refs/remotes/origin/develop"])
    );
}

fn state(repo: &Path) -> (String, String, String, String, Vec<u8>) {
    (
        git(repo, &["for-each-ref", "refs/heads", "refs/stash"]),
        git(repo, &["symbolic-ref", "HEAD"]),
        git(repo, &["status", "--porcelain=v2"]),
        git(repo, &["for-each-ref", "refs/remotes"]),
        fs::read(repo.join(".git/config")).unwrap(),
    )
}

#[test]
fn explorer_l_historique_ca_5_an_unreachable_origin_is_offline_and_changes_no_branch_head_or_config(
) {
    let sb = Sandbox::new("offline");
    let repo = offline_repo(
        &sb,
        "ssh: Could not resolve hostname example.invalid: nodename nor servname provided, or not known",
    );
    let before = state(&repo);

    let result = fetch_repository(&repo);
    assert!(
        matches!(result, Err(FetchFailureView::Offline { .. })),
        "{result:?}"
    );
    let all = fetch_all_repository(&repo);
    assert!(
        matches!(all, Err(FetchFailureView::Offline { .. })),
        "{all:?}"
    );

    assert_eq!(state(&repo), before);
}

#[test]
fn explorer_l_historique_ca_5_a_refused_key_is_a_failure_not_offline() {
    let sb = Sandbox::new("denied");
    let repo = offline_repo(&sb, "git@github.com: Permission denied (publickey).");

    let result = fetch_repository(&repo);

    assert!(
        matches!(&result, Err(FetchFailureView::Failed { message }) if message.starts_with("Fetch failed: ") && message.contains("Permission denied (publickey).")),
        "{result:?}"
    );
}

#[test]
fn synchroniser_ca_14_remotes_are_offered_only_without_origin_and_with_a_remote_for_an_unpublished_branch(
) {
    let sb = Sandbox::new("choices");
    let repo = sb.repo_from("push.sh", "other-remote");
    assert_eq!(push_remote_choices(&repo), vec!["backup".to_string()]);
    fs::remove_dir_all(sb.home.join("Dev")).unwrap();

    let none = sb.repo_from("push.sh", "no-origin");
    assert!(push_remote_choices(&none).is_empty());
    fs::remove_dir_all(sb.home.join("Dev")).unwrap();

    let with_origin = sb.repo_from("push.sh", "unpublished");
    assert!(push_remote_choices(&with_origin).is_empty());
    fs::remove_dir_all(sb.home.join("Dev")).unwrap();

    let published = sb.repo_from("push.sh", "published");
    assert!(push_remote_choices(&published).is_empty());
}

#[test]
fn synchroniser_ca_14_a_conform_repository_publishes_on_the_chosen_remote_and_tracks_it() {
    let sb = Sandbox::new("choose");
    let repo = sb.pushable("Alice Martin", "alice@example.com");
    let backup = format!("{}-backup.git", repo.display());
    let head = git(&repo, &["rev-parse", "HEAD"]);

    let view = push_repository_to(&sb.store, &sb.home, &repo, "backup").unwrap();

    assert_eq!(
        git(Path::new(&backup), &["rev-parse", "refs/heads/local-only"]),
        head
    );
    assert_eq!(
        git(&repo, &["config", "branch.local-only.remote"]),
        "backup"
    );
    let current = view.refs.iter().find(|r| r.current).unwrap();
    assert_eq!(current.upstream.as_deref(), Some("backup/local-only"));
}

#[test]
fn synchroniser_ca_14_a_faulty_commit_refuses_the_push_to_the_chosen_remote_and_its_bare_is_unchanged(
) {
    let sb = Sandbox::new("faulty");
    // Le profil attend « Jag Work » : le commit de la fixture (Alice Martin) est fautif pour le remote choisi.
    let repo = sb.pushable("Jag Work", "jag@work.fr");
    let backup = format!("{}-backup.git", repo.display());
    let config = fs::read(repo.join(".git/config")).unwrap();
    let refs = git(Path::new(&backup), &["for-each-ref"]);

    let error = push_repository_to(&sb.store, &sb.home, &repo, "backup")
        .unwrap_err()
        .message();

    assert!(error.contains("Profile Work expects"), "{error}");
    assert!(!refs.contains("local-only"));
    assert_eq!(git(Path::new(&backup), &["for-each-ref"]), refs);
    assert_eq!(fs::read(repo.join(".git/config")).unwrap(), config);
}

#[test]
fn demarrer_un_depot_ca_24_the_copied_command_is_exactly_xcode_select_install() {
    assert_eq!(
        octogit_app::commands::INSTALL_COMMAND,
        "xcode-select --install"
    );
}

#[test]
fn synchroniser_ca_14_a_tracked_branch_or_a_repository_with_origin_is_refused_by_the_core_and_keeps_its_tracking(
) {
    let sb = Sandbox::new("tracked");
    // `other-remote` sans origin, mais la branche courante suivie : refus, suivi inchangé.
    let repo = sb.pushable("Alice Martin", "alice@example.com");
    git(&repo, &["push", "--set-upstream", "backup", "local-only"]);
    let config = fs::read(repo.join(".git/config")).unwrap();
    let error = push_repository_to(&sb.store, &sb.home, &repo, "backup")
        .unwrap_err()
        .message();
    assert_eq!(error, "This branch is already published.");
    assert_eq!(fs::read(repo.join(".git/config")).unwrap(), config);

    // Dépôt conforme avec `origin`, branche non publiée : refus, aucun suivi créé.
    let sb = Sandbox::new("with-origin");
    let repo = sb.pushable("Alice Martin", "alice@example.com");
    let backup = format!("{}-backup.git", repo.display());
    git(&repo, &["remote", "add", "origin", &backup]);
    let config = fs::read(repo.join(".git/config")).unwrap();
    let error = push_repository_to(&sb.store, &sb.home, &repo, "backup")
        .unwrap_err()
        .message();
    assert_eq!(error, "This repository has an origin remote.");
    assert_eq!(fs::read(repo.join(".git/config")).unwrap(), config);
    assert!(!git(Path::new(&backup), &["for-each-ref"]).contains("local-only"));
}

#[test]
fn synchroniser_ca_14_an_unknown_remote_is_refused_and_writes_nothing() {
    let sb = Sandbox::new("unknown");
    let repo = sb.pushable("Alice Martin", "alice@example.com");
    let config = fs::read(repo.join(".git/config")).unwrap();

    let error = push_repository_to(&sb.store, &sb.home, &repo, "nowhere")
        .unwrap_err()
        .message();

    assert_eq!(error, "Unknown remote nowhere.");
    assert_eq!(fs::read(repo.join(".git/config")).unwrap(), config);
}
