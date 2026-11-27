//! Détection des renommages (S-76) : `CommitDetail`, `DiffView` et `WorkingChanges`.

use std::path::{Path, PathBuf};
use std::process::Command;

use octogit_git::{
    read_commit_detail, read_commits, read_file_diff, read_working_diff, read_working_tree,
    reset_hard_loss, unstage_file, unstage_lines, ChangeStatus, DiffLineKind, FileChange, FileDiff,
    FileDiffContent,
};

struct Fixture(PathBuf);

impl Fixture {
    fn new() -> Self {
        use std::sync::atomic::{AtomicU32, Ordering};
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "octogit-rename-test-{}-{}",
            std::process::id(),
            N.fetch_add(1, Ordering::SeqCst)
        ));
        let script = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../fixtures/rename.sh");
        let status = Command::new("sh")
            .arg(script)
            .arg(dir.join("repo"))
            .status()
            .expect("fixture script runs");
        assert!(status.success());
        Fixture(dir.join("repo"))
    }

    fn commit(&self, summary: &str) -> String {
        read_commits(&self.0, 100)
            .unwrap()
            .into_iter()
            .find(|c| c.summary == summary)
            .unwrap_or_else(|| panic!("no commit {summary}"))
            .id
    }
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(self.0.parent().unwrap());
    }
}

fn entries(files: &[FileChange]) -> Vec<(&str, ChangeStatus, Option<&str>)> {
    files
        .iter()
        .map(|f| (f.path.as_str(), f.status, f.old_path.as_deref()))
        .collect()
}

fn changed_lines(diff: &FileDiff) -> usize {
    match &diff.content {
        FileDiffContent::Text(lines) => lines
            .iter()
            .filter(|l| l.kind != DiffLineKind::Context)
            .count(),
        FileDiffContent::Binary { .. } => panic!("text expected"),
    }
}

#[test]
fn explorer_l_historique_ca_24_commit_detail_lists_a_rename_once_under_its_new_path() {
    let fx = Fixture::new();
    let detail = read_commit_detail(&fx.0, &fx.commit("Move files")).unwrap();
    assert_eq!(
        entries(&detail.files),
        [
            ("docs/notes.txt", ChangeStatus::Renamed, Some("notes.txt")),
            ("report-v2.txt", ChangeStatus::Renamed, Some("report.txt")),
            ("small.txt", ChangeStatus::Deleted, None),
            ("tiny.txt", ChangeStatus::Added, None),
        ]
    );
}

#[test]
fn explorer_l_historique_ca_24_a_merge_is_compared_to_its_first_parent() {
    let fx = Fixture::new();
    let detail = read_commit_detail(&fx.0, &fx.commit("Merge side")).unwrap();
    assert_eq!(
        entries(&detail.files),
        [("side-renamed.txt", ChangeStatus::Renamed, Some("side.txt"))]
    );
}

#[test]
fn explorer_l_historique_ca_42_file_diff_of_a_pure_rename_goes_from_the_old_content_to_the_new() {
    let fx = Fixture::new();
    let diff = read_file_diff(&fx.0, &fx.commit("Move files"), "docs/notes.txt").unwrap();
    assert_eq!(diff.status, ChangeStatus::Renamed);
    assert_eq!(diff.old_path.as_deref(), Some("notes.txt"));
    assert_eq!(diff.path, "docs/notes.txt");
    assert_eq!(changed_lines(&diff), 0);
    let FileDiffContent::Text(lines) = &diff.content else {
        panic!("text expected")
    };
    assert_eq!(lines.len(), 10);
}

#[test]
fn explorer_l_historique_ca_42_file_diff_of_a_rename_with_edits_shows_only_the_edit() {
    let fx = Fixture::new();
    let diff = read_file_diff(&fx.0, &fx.commit("Move files"), "report-v2.txt").unwrap();
    assert_eq!(diff.status, ChangeStatus::Renamed);
    assert_eq!(diff.old_path.as_deref(), Some("report.txt"));
    assert_eq!(changed_lines(&diff), 2);
}

#[test]
fn explorer_l_historique_ca_42_below_the_threshold_a_file_stays_added_without_old_path() {
    let fx = Fixture::new();
    let diff = read_file_diff(&fx.0, &fx.commit("Move files"), "tiny.txt").unwrap();
    assert_eq!(diff.status, ChangeStatus::Added);
    assert_eq!(diff.old_path, None);
}

#[test]
fn preparer_un_commit_ca_3_a_staged_move_is_one_renamed_entry_and_an_unstaged_move_stays_two() {
    let fx = Fixture::new();
    let tree = read_working_tree(&fx.0).unwrap();
    assert_eq!(
        entries(&tree.staged),
        [(
            "staged-new.txt",
            ChangeStatus::Renamed,
            Some("staged-old.txt")
        )]
    );
    assert_eq!(
        entries(&tree.unstaged),
        [
            ("loose.txt", ChangeStatus::Deleted, None),
            ("moved/loose.txt", ChangeStatus::Untracked, None)
        ]
    );
}

#[test]
fn preparer_un_commit_ca_31_staged_diff_of_a_rename_goes_from_the_old_path_in_head() {
    let fx = Fixture::new();
    let diff = read_working_diff(&fx.0, "staged-new.txt", true).unwrap();
    assert_eq!(diff.status, ChangeStatus::Renamed);
    assert_eq!(diff.old_path.as_deref(), Some("staged-old.txt"));
    assert_eq!(changed_lines(&diff), 0);
}

#[test]
fn preparer_un_commit_ca_31_working_diff_of_an_unstaged_move_stays_untracked() {
    let fx = Fixture::new();
    let diff = read_working_diff(&fx.0, "moved/loose.txt", false).unwrap();
    assert_eq!(diff.status, ChangeStatus::Untracked);
    assert_eq!(diff.old_path, None);
}

#[test]
fn preparer_un_commit_ca_3_reset_hard_loss_lists_a_staged_rename_as_a_deletion_and_an_addition() {
    let fx = Fixture::new();
    let loss = reset_hard_loss(&fx.0, "HEAD").unwrap();
    assert_eq!(
        entries(&loss.files),
        [
            ("loose.txt", ChangeStatus::Deleted, None),
            ("staged-new.txt", ChangeStatus::Added, None),
            ("staged-old.txt", ChangeStatus::Deleted, None),
        ]
    );
}

#[test]
fn preparer_un_commit_ca_31_unstage_lines_on_a_renamed_file_is_refused_and_the_index_is_unchanged()
{
    let fx = Fixture::new();
    let err = unstage_lines(&fx.0, "staged-new.txt", &[0]).unwrap_err();
    assert!(
        err.to_string()
            .contains("A renamed file is unstaged as a whole"),
        "{err}"
    );
    let tree = read_working_tree(&fx.0).unwrap();
    assert_eq!(
        entries(&tree.staged),
        [(
            "staged-new.txt",
            ChangeStatus::Renamed,
            Some("staged-old.txt")
        )]
    );
}

#[test]
fn preparer_un_commit_ca_3_unstage_of_a_renamed_line_acts_on_the_old_and_the_new_path() {
    let fx = Fixture::new();
    let tree = unstage_file(&fx.0, "staged-new.txt").unwrap();
    assert!(tree.staged.is_empty(), "{:?}", tree.staged);
    assert_eq!(
        entries(&tree.unstaged),
        [
            ("loose.txt", ChangeStatus::Deleted, None),
            ("moved/loose.txt", ChangeStatus::Untracked, None),
            ("staged-new.txt", ChangeStatus::Untracked, None),
            ("staged-old.txt", ChangeStatus::Deleted, None),
        ]
    );
}
