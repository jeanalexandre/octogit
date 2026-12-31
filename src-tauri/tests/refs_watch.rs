//! Un geste d'Octogit qui écrit des refs rend déjà le dépôt relu : la surveillance ne redemande pas une lecture
//! (explorer-l-historique CA-93). Un geste fait au terminal, si.

use std::path::Path;
use std::process::Command;
use std::sync::mpsc;
use std::time::Duration;

use octogit_app::working_tree::{RepositoryChanged, ResetModeView};
use octogit_app::{fetch, launch, working_tree};

/// Plus long que la plus longue rafale du watcher.
const SILENCE: Duration = Duration::from_millis(600);

fn git(repo: &Path, args: &[&str]) {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo)
        .args(args)
        .output()
        .unwrap();
    assert!(output.status.success(), "git {args:?}: {output:?}");
}

#[test]
fn explorer_l_historique_ca_93_only_a_change_made_outside_octogit_asks_for_a_new_reading() {
    let dir = std::env::temp_dir().join(format!("octogit-app-refs-watch-{}", std::process::id()));
    let repo = dir.join("repo");
    let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../fixtures/branches.sh");
    assert!(Command::new("sh")
        .arg(script)
        .arg(&repo)
        .status()
        .unwrap()
        .success());
    let head = launch::repository_view(&repo).unwrap().commits[0]
        .id
        .clone();
    let (tx, events) = mpsc::channel::<RepositoryChanged>();
    let _watcher = working_tree::watch(
        &repo,
        |_| {},
        |_| {},
        move |event| {
            let _ = tx.send(event);
        },
    )
    .unwrap();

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
        .recv_timeout(Duration::from_secs(5))
        .expect("the change made at the terminal is reported");
    assert_eq!(event.path, repo.to_string_lossy());
    let _ = std::fs::remove_dir_all(&dir);
}
