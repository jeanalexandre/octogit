# Worktrees

This page describes how `History` shows the worktrees of a repository, moves between them and deletes them. Expected behavior: `docs/specs/utiliser-les-worktrees.md`. Octogit does not create, move, lock or unlock a worktree.

## What is shown

- The **Worktrees** section of `BranchSidebar`, after Local, lists the main worktree, then the linked ones in alphabetical order: folder name, then branch or short SHA (detached HEAD); the full path is the tooltip. The open worktree is marked as current. When the main worktree is alone, only the header is shown ("Worktrees · 0"). A bare repository has no main worktree.
- In the graph, the label of a branch checked out in another worktree has a tree icon (Lucide `tree-pine`) instead of the computer icon, with the tooltip "Checked out in worktree slot-1".
- A worktree with a detached HEAD has its own label on its commit, named after its folder. The graph walks that commit even when no ref reaches it.
- A worktree whose folder is gone stays listed, dimmed, with "Folder not found: `<path>`". It does not open.
- The list is read again when the window gets the focus, and as soon as `git worktree add` or `git worktree remove` runs in a terminal (event `repository-changed`). The folder of another worktree deleted by hand shows on the next focus.
- When the open worktree is removed, or its folder deleted, the main worktree takes its place at once (another worktree in a bare repository), with a `Toast` "Folder not found: `<path>`". This also applies during an operation in progress, and keeps `ProfileSettings` open.

## Opening a worktree

- Double-click or Enter on a row or a detached label, or **Open worktree** in its menu (right-click, menu key or Shift+F10), shows the worktree in the same window. The main worktree opens the same way.
- On a graph row with several labels, Tab goes from the group to the label of the worktree.
- Every checkout gesture on a branch occupied by another worktree, or on an `origin/…` whose local branch is, opens that worktree instead. No branch moves.
- **Delete local** is disabled on an occupied branch. A merge or a rebase that would first have to check out an occupied branch is refused by a `Toast`.
- Opening is disabled during an operation in progress, like opening another repository.

## Deleting a worktree

- **Delete worktree** is in the menu of a worktree row, of a detached label and of a local branch occupied by another worktree. It is disabled, with its reason, on the main worktree, the open one, a locked one, and when an operation is in progress in the open worktree or in the one to delete.
- `DeleteWorktreeDialog` always asks first. What will be lost is read when it opens: number of uncommitted files (an untracked nested Git repository counts for one), and commits of the branch that no other local or remote branch holds.
- "Also delete branch" deletes the local branch after the worktree, never the one on `origin`. Its state is saved in the profile of the repository when the deletion is confirmed (`delete_worktree_branch` in `profiles.json`), and has no field in `ProfileSettings`. Without a profile it is always checked.
- When the folder is already gone, only its entry is removed. Other missing worktrees keep theirs.
- A worktree whose folder holds another worktree is refused by a `Toast`: Git would delete both.
- If Git fails, a `Toast` with "Details" says so, and the branch is kept when the worktree could not be deleted. Git can remove the worktree and still fail to delete its whole folder (a file held open, permissions): the `Toast` then gives the path of the folder to delete by hand, since Octogit no longer lists it.

## Profile and recent repositories

- Rules and the manual choice are those of the main repository, whatever the path of the worktree: all worktrees share one `.git/config`. Choosing a profile from a worktree applies to the whole repository.
- **Open worktree** puts the main repository, not the worktree, at the top of Recent, so the main repository opens on relaunch. A worktree opened with **Open folder…** is added to Recent like any folder.

## Tests

- `crates/git/tests/worktree.rs`, `src-tauri/tests/worktree.rs`, `src/App.worktree.test.ts`, `src/lib/worktrees.test.ts`, `src/lib/components/CommitGraphWorktree.test.ts`, `src/lib/components/RefContextMenuWorktree.test.ts`, `src/lib/components/DeleteWorktreeDialog.test.ts`, `e2e/worktrees.spec.ts`. Fixture: `fixtures/worktrees.sh`.
