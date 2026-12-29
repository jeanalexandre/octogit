# Worktrees

This page describes how `History` shows the worktrees of a repository and moves between them. Expected behavior: `docs/specs/utiliser-les-worktrees.md`. Octogit does not create, move, lock or remove a worktree.

## What is shown

- The **Worktrees** section of `BranchSidebar`, after Local, lists the main worktree, then the linked ones in alphabetical order: folder name, then branch or short SHA (detached HEAD); the full path is the tooltip. The open worktree is marked as current. When the main worktree is alone, only the header is shown ("Worktrees · 0"). A bare repository has no main worktree.
- In the graph, the label of a branch checked out in another worktree has a tree icon (Lucide `tree-pine`) instead of the computer icon, with the tooltip "Checked out in worktree slot-1".
- A worktree with a detached HEAD has its own label on its commit, named after its folder. The graph walks that commit even when no ref reaches it.
- A worktree whose folder is gone stays listed, dimmed, with "Folder not found: `<path>`". It does not open.
- The list is read again when the window gets the focus, and as soon as `git worktree add` or `git worktree remove` runs in a terminal (event `worktrees-changed`). The folder of another worktree deleted by hand shows on the next focus.
- When the open worktree is removed, or its folder deleted, the main worktree takes its place at once (another worktree in a bare repository), with a `Toast` "Folder not found: `<path>`". This also applies during an operation in progress, and keeps `ProfileSettings` open.

## Opening a worktree

- Double-click or Enter on a row or a detached label, or **Open worktree** in its menu (right-click, menu key or Shift+F10), shows the worktree in the same window. The main worktree opens the same way.
- On a graph row with several labels, Tab goes from the group to the label of the worktree.
- Every checkout gesture on a branch occupied by another worktree, or on an `origin/…` whose local branch is, opens that worktree instead. No branch moves.
- **Delete local** is disabled on an occupied branch. A merge or a rebase that would first have to check out an occupied branch is refused by a `Toast`.
- Opening is disabled during an operation in progress, like opening another repository.

## Profile and recent repositories

- Rules and the manual choice are those of the main repository, whatever the path of the worktree: all worktrees share one `.git/config`. Choosing a profile from a worktree applies to the whole repository.
- **Open worktree** puts the main repository, not the worktree, at the top of Recent, so the main repository opens on relaunch. A worktree opened with **Open folder…** is added to Recent like any folder.

## Tests

- `crates/git/tests/worktree.rs`, `src-tauri/tests/worktree.rs`, `src/App.worktree.test.ts`, `src/lib/worktrees.test.ts`, `src/lib/components/CommitGraphWorktree.test.ts`, `src/lib/components/RefContextMenuWorktree.test.ts`, `e2e/worktrees.spec.ts`. Fixture: `fixtures/worktrees.sh`.
