# History graph and repository actions

This page describes the `History` screen: the commit graph, its columns, the WIP row and `WorkingChanges`, `BranchSidebar`, and every repository action reachable from the graph (checkout, branches, diffs, staging, discard, stash, reset, cherry-pick, revert, merge, rebase, tags, search). Related pages: [profiles](profiles.md), [fetch](fetch.md), [push](push.md), [appearance and keyboard](appearance-and-keyboard.md). See also [local setup](../local-setup.md) and [release](../release.md).

## Graph

- The graph is a virtualized list (only the visible rows, plus a few of margin, exist in the DOM).
  - Colored lanes are drawn in SVG, row by row.
  - Nodes are circles filled with the branch color, with the author's initials in bold `on-label` (white in light theme, dark in dark theme). A stash is a square with the same fill, an `on-label` archive icon and no initials. A merge commit is a solid 12 px dot with no initials, in the color of the first parent's lane. The node of a commit (circle or merge dot) is focusable and has the same "Name `<address>`" tooltip as the Author column, on hover and on focus, opened above the node without covering the row's message; the WIP row and a stash have none and are not focusable.
  - Gitmoji codes of a commit message (`:bug:`) read as emoji wherever a message is displayed (`src/lib/gitmoji.ts`); input fields, search and Git keep the raw text. Tests: `src/lib/gitmoji.test.ts`, `e2e/gitmoji.spec.ts`.
  - Dates are relative. The absolute time is shown on hover over the date, and also when the row's summary button has keyboard focus: "2026-11-04 14:32", local time zone.
  - A help bar sits at the bottom.
  - Up to 10,000 commits are read.
- Every row (commit, stash or WIP) carries a band tinted with the color of its lane, from the center of its node (`[data-band-graph]`, under the lanes: 7% in dark, 5% in light) to the last visible column (`[data-band]`, from the message on: 14% / 10%). No line opens the row.
  - On hover of an unselected row, the band goes to 12% / 9% in the graph and 24% / 18% from the message on, with no frame or glow. The selected row does not change.
  - A row without a `RefLabel`, hovered or whose summary has keyboard focus, recalls in the refs column the branch of its lane (walking up the first parents: the highest-priority local branch, otherwise a lone remote one, never a tag) as a label with a translucent outline (the lane color at 25 % opacity, no fill, name in `muted`, no glow; `RefLabel` with `recall`, no gesture). Its text never carries the `origin/` prefix, and it is preceded by the icons of the `RefLabel` of that branch (computer, or target for the current one, for a local branch; cloud for a remote or published one; both for a local branch with its `origin/…` on the same commit). It is computed on demand for that single row (`src/lib/laneBranch.ts`, deduced from the edges of the layout).
- Halo: in an effective dark theme with Halo checked, the nodes (commit, merge, WIP and stash), the wire of the labels in the refs column and the frame of the selected row carry a glow (tokens `--halo-node`, `--halo-refs`, `--halo-frame` of `src/lib/styles/tokens.css`; `none` in a light theme or with Halo unchecked). The `.lanes` cell clips at 8 px (`overflow-clip-margin`) so a node's glow is never cut at the top or bottom of its row. The lane strokes and the WIP line (a straight dotted line on the current branch's lane, in the WIP row and in the list) never glow, so branches stay sharp on every platform: no `filter` on graph SVG strokes, since WebKit ignores it on inner SVG elements and Chromium draws it as a blur.
  - Lanes (`drop-shadow`), nodes and the refs wire (`box-shadow`) carry an outer glow of 8 px. The selection frame and the WIP line keep their current glow.
  - The row band and the hovered row never carry one.
  - Tests: `src/lib/styles/halo.test.ts`, `e2e/appearance.spec.ts`.
- The selected row (commit, stash or WIP) is surrounded by a single frame (`[data-frame]`, border `--focus`, background `--selection`), from the Graph column to the last visible column (SHA, or the previous one if it is hidden). No other row has one.
  - ↑ / ↓ move to the previous (more recent) or next (older) row, WIP counted first, with no wrap-around. The panel follows and the graph scrolls to keep the row in view.
  - The arrows do nothing in an input field, nor when a menu, a selector, a dialog or the floating pane of `BranchSidebar` is open, nor with focus in `BranchSidebar`, nor with a modifier key (Alt+↑ / ↓ remain for `InteractiveRebase` and `ProfileSettings`).
  - Tests: `src/lib/screens/History.test.ts`, `src/lib/components/CommitGraph.test.ts`, `e2e/graph-arrows.spec.ts`.
- The graph starts from HEAD and from all refs (local branches, `origin/…`, tags, stashes).
  - A branch, a tag or an `origin/…` created, moved or deleted outside Octogit shows in the graph and in `BranchSidebar` in under 1 s, without a gesture (event `repository-changed`), from the main worktree or a linked one. The selection, the displayed profile and an open diff stay. Tests: `crates/git/tests/refs_watch.rs`, `src-tauri/tests/refs_watch.rs`, `e2e/refs-outside.spec.ts`.
  - Each ref is a label (`RefLabel`) in the left column, linked by a wire to its commit's node, and an entry of `BranchSidebar`. A stash is a node of which only the first parent is kept.
  - A remote-only label (`origin/…` without a local branch on that commit) has a solid outline in the lane color at 50 % opacity, no fill, no dotted line, its name in `muted` (at least 4.5:1 on its background) and the cloud icon before the name; it carries no Halo glow. The text of a remote-only label of `origin` is the branch name without the `origin/` prefix ("feature/graph"); that of another remote keeps its prefix ("upstream/feature/graph"). The title, the accessible name and the gestures keep the full name (`origin/feature/graph`). `displayName` in `src/lib/refLabels.ts` computes the text.
  - The ahead and behind counts of the current branch relative to its tracked remote branch (`branch.<name>.remote` and `.merge`) appear on line 1 of the `Toolbar`, on the right ("↑2 ↓3", without a branch name). Without tracking, "Not published" replaces the numbers.

## Columns

- A right-click on the header (from the keyboard: the menu key or Shift+F10 from the focused header) hides or shows the author, date and SHA columns. The choice is kept in `preferences.json` (field `hidden_columns`) under `OCTOGIT_DATA_DIR`.
- The refs ("Branch / Tag"), author, date and SHA columns are resized by dragging the right edge of their header (role `separator`, `aria-label` "Resize `<title>` column", focusable: left and right arrows, 10 px per press). A double-click on this edge returns to the default width (refs 180 px, author 160 px, date 110 px, SHA 76 px).
  - A column does not shrink below its fully displayed title. It does not grow beyond the width that leaves at least 200 px to the message, graph separator included (dragging the graph separator respects the same bound, without going below 64 px).
  - Narrow window: when the message would no longer have 200 px, the four columns shrink together (proportionally to what they have above their title, none below its title), with no horizontal scrollbar. Only the display is constrained; the set widths do not change and come back when room returns (window widened, right panel hidden, Octogit reopened).
  - A hidden column is not counted in the calculation and keeps its set width when shown again.
  - Widths are global (shared by all repositories) and stored at the end of the gesture in `preferences.json` (field `column_widths`: keys `refs`, `author`, `date`, `sha`, width in pixels; a missing key means the default width; the file goes to `version` 7, versions 1 to 6 are read without loss). A write failure is ignored.
  - Commands `get_column_widths` and `set_column_widths`; code: `src/lib/columnWidths.ts` and `CommitGraph.svelte`.
- The refs column is 180 px wide by default, or the set width.
  - Each commit shows only one `RefLabel` there, the priority one (current, otherwise local, otherwise lone remote, otherwise tag), truncated at the end with "…", followed by "+n" for the n other refs. A local branch and its `origin/…` on the same commit stay a single label with two icons.
  - On hover or keyboard focus of the label, all the labels of the row appear in full, stacked over the graph, in their variant.
  - The author name is focusable and its tooltip shows "Name `<address>`" (on hover and on focus), opened above the name, left edge on the Author column, without covering the row's message. The node of the commit shows the same tooltip (also when the column is hidden).

### Graph width

- Graph width: the lanes column shows all the repository's lanes by default, within 40% of the graph area (the commit list: refs column, lanes, message, without `BranchSidebar` or the right panel).
  - When lanes exceed, they are cut off and a fade (a gradient toward the surface, with no color of its own) at the right edge signals it.
  - This default width is computed when the repository is opened, then frozen: a fetch that adds lanes does not change it (the new ones are cut off, with the fade). Reopening the repository recomputes it.
- The graph column is at least 64 px wide, by default as when dragged (a one-lane repository: 64 px, the "Graph" header fully visible). A stored width smaller than that is displayed at 64 px, without rewriting `repositories.json`.
  - It also does not exceed what leaves 200 px to the message once the other columns are at their full title. On a narrow area (1280 px, `BranchSidebar` and right panel open), the 40% default may be displayed a little narrower, without the stored width changing.
- The separator between the graph and the message (role `separator`, `aria-label` "Resize graph") is dragged with the mouse (the width follows the pointer, written at the end of the drag) or set from the keyboard (focus, left and right arrows: one lane per press). A double-click on it returns to the default, recomputed on the lanes present.
  - The set width is stored per repository in `repositories.json` (field `graph_widths`: repository path, then width in pixels; absent means the default). A write failure is ignored.

## Commit detail

- A click on a commit opens `CommitDetail` on the right: message, author, date, SHA, "Signed" (`gpgsig` header present, validity not verified) or "Not signed", and the changed files (for a merge: relative to the first parent).
  - The description read is limited to 8 lines, about 160 px, then scrolls inside: the header and the file list do not move. A short description is displayed in full.
  - Each file is preceded by a 16 px status icon (component `FileStatusIcon`, no letter: pencil modified, + added, − deleted, → renamed; tooltip "Modified", "Added", "Deleted", "Renamed"). The same icon precedes the file name at the top of `DiffView`, and the file list of `ResetHardDialog`.
  - A file path stays on one line (component `FilePath`): folders in `muted`, file name in `ink`. When it does not fit, whole folders give way to a single "…", the closest to the name first (`src/lib/…/CommitGraph.svelte`), then the name is cut in its middle (`CommitG…ph.svelte`). A cut path is whole in a tooltip on hover and on keyboard focus of its row. Same rule in `WorkingChanges`, `DiffView`, `ConflictResolver`, `ConflictPane` and `ResetHardDialog`.
  - A rename (similarity of at least 50%, Git's default threshold, read by `git diff-tree -M --name-status -z` in `crates/git/src/rename.rs`) is listed only once, under its new path alone, with the → "Renamed" icon. Below 50%, a deleted file and an added one.
- **Checkout from `CommitDetail`**: the Checkout button exists only if the commit carries a branch.
  - A single local branch: it becomes current.
  - Several: a menu lists the branches (arrows, Enter, Esc) and the checkout happens only after the choice.
  - Only an `origin/…`: the same checkout as that `origin/…`'s (creation of the local branch with tracking, or reset of the local branch onto it if it differs).
  - No branch: no Checkout, "Create branch here" is still offered.
  - The commit's tags and stashes do not count.

## Working changes

### The WIP row

- The WIP row opens the graph, above the first commit (node as an empty dotted circle, without initials, in the color of the lane of the commit HEAD points to, linked to its node by a dotted line of that color).
  - The WIP has no lane of its own: it is on the current branch's lane, linked to its last commit by a straight, vertical dotted line, without a bend.
  - This lane is reserved by the Rust layout (`layout(commits, wip_head)`, crate `git`) as long as the WIP row exists: another branch that would occupy it above the current branch's last commit moves to the next free lane, the other branches do not move, and no shift is done at display time (an oblique or horizontal edge of another branch may cross the line: accepted limit).
  - The layout is recomputed by the command `get_graph(path, wip)`, called by `History` when the WIP row appears (without WIP, `History` keeps the layout of the opened repository). The line is a single layer of the list, independent of virtualization.
  - The width of the graph column and the separator do not change when the WIP row appears: a pushed lane that no longer fits is cut off with the fade, and a double-click on the separator recomputes the default width counting the lanes of the layout with the WIP, added lane included.
  - On a clean tree, neither node nor line: the lane is no longer reserved and each branch takes its lane back.
  - The `RefLabel` of the current branch carries the ◎ target (Lucide `crosshair`) in place of the computer icon and its name in bold; the other labels are in normal weight. `origin/…` and `BranchSidebar` do not change.
- The WIP row exists only if there are changes. It is then selected when a repository is opened and carries one counter per status after "WIP": the file status icon and a number, in the order modified, added (untracked files included), deleted, renamed, conflict. Only non-zero counters are shown; each has a tooltip ("3 modified", "1 conflict", "2 conflicts") and the row's accessible name lists them ("WIP, 3 modified, 5 added"). A file both staged and unstaged counts once: conflict if conflicted, else deleted if deleted in Unstaged, else its staged status. Counting lives in `src/lib/wipCounts.ts`.
  - On a clean tree, there is no WIP row: the last commit of the current branch is selected, with its `CommitDetail` ("No changes" no longer exists).
  - The row comes back in under 1 s when a change appears, including outside Octogit, without changing the selection or the panel. It disappears when the tree becomes clean again (the last commit, or the commit that was just created, is then selected).
  - Esc does not leave the WIP row.
  - A repository without commits shows only this row (no more "No commits yet.").

### WorkingChanges

- Selected, the WIP row shows `WorkingChanges` on the right in place of `CommitDetail`:
  - "Unstaged · n" (modified, deleted, untracked) with **Stage all**;
  - "Staged · n" with **Unstage all**;
  - each file with its status icon (pencil, +, −, →; ? and ⚠; tooltip with the status name) and its path;
  - repository without commits and clean tree: "Working tree clean.", Commit disabled (Stash comes with S-32).
- Stage all runs `git add --all` (untracked files included), Unstage all runs `git reset --quiet`. The state is read with `gix` (the index is not rewritten).
- Renames: detected only in "Staged" (index against `HEAD`, Git's default similarity threshold, like `git status`).
  - A `git mv` is a single row → "Renamed" at the new path alone.
  - An unstaged move stays − "Deleted" and ? "Untracked" in "Unstaged".
  - Unstage of a renamed row (and Unstage file in `DiffView`) undoes the old and the new path together. Unstage hunk and Unstage selected lines are disabled for a staged rename (only Unstage file remains).
- Fixture `fixtures/rename.sh <folder>` (commit "Move files": a pure rename, a rename modified by more than 50%, a deletion and an addition under 50%; merge "Merge side"; staged `git mv` `staged-new.txt` and unstaged move `moved/loose.txt`). Tests `crates/git/tests/rename.rs`, `e2e/diff-view.spec.ts`, `e2e/working-changes.spec.ts`.

### Committing

- Below the lists, `WorkingChanges` has the **Summary** and **Description** fields, the **Amend last commit** checkbox and the **Commit to `<branch>`** button (Cmd+Enter from either field does the same).
  - The commit goes through the `git` binary (`git commit -F -`, message = summary, blank line, description): author, committer and signature come from the local `.git/config`, nothing is written to `~/.gitconfig`, and nothing is staged automatically.
  - Commit is disabled and dimmed (`aria-disabled`, focusable). Its reason, "Summary required" (empty summary), "No staged changes" (nothing staged) or "Merge in progress", is read in a tooltip on hover and on keyboard focus (`ReasonTip`), with no message line under the button or under Summary.
  - After the commit, Staged empties, unstaged files remain, the fields empty and the new commit is at the top of the graph.
  - When the repository is attached to a conforming profile, "✓ Identity matches profile Work · `<user.email>`" is shown under the button.
- **Non-conforming identity** (one of the four values of the local `.git/config` differs from the profile, including changed in the terminal after opening):
  - `WorkingChanges` shows "Identity does not match profile Work.", then, for each differing value, "Expected: `<profile value>`" and "Found in .git/config: `<local value>`" ("(not set)" if absent), and **Fix repository identity**.
  - Commit is disabled, Cmd+Enter and Amend create nothing, and the badge goes to "⚠ … identity mismatch".
  - The core also refuses the commit at the moment it is launched (`Identity does not match profile Work.`), without relying on the display: `git log` stays unchanged.
  - **Fix repository identity** writes the profile's values like Overwrite (targeted keys, the rest of `.git/config` intact); Commit becomes available again and "Identity matches profile Work" is shown.
  - The blocking of a repository without a profile, of Push and of other operations comes with S-21 and following.
- **Amend last commit**: checking it fills the fields with the last commit's message (editable); unchecking returns the draft typed before, identically. Commit then replaces the last commit (`git commit --amend`, new SHA, same parent, staged files and typed message).
- A Git refusal (hook, signature) of a commit or an amend is a one-line error `Toast` with "Details" (raw Git output), which closes only through its button; the fields keep the typed message. A successful commit emits no `Toast`.
- The height of **Description** follows the number of lines typed up to 8 (8 × 20 px, about 160 px), then stays fixed: the field scrolls internally, all its lines are kept and committed, and Commit remains fully visible at the same position, without panel scrolling (`src/lib/descriptionBox.ts`, `resize` disabled; tests: `WorkingChanges.test.ts`, `CommitDetail.test.ts`, `e2e/commit.spec.ts`, `e2e/amend-detail.spec.ts`).

### Fixing the last commit's message from `CommitDetail`

- **Fix the last commit's message from `CommitDetail`**: on a clean tree, the `CommitDetail` of the last commit of the current branch has the **Summary** and **Description** fields pre-filled with its message (editable) and the **Amend `<sha>`** button (sha abbreviated to 7 characters, Cmd+Enter from either field does the same); no Commit button.
  - Amend is disabled and dimmed while the message is identical to the original (no reason), and if Summary is empty: the button's tooltip, on hover and on keyboard focus, says "Summary required", with no line under the button or under Summary.
  - A Git refusal of the amend is an error `Toast` with "Details" (the fields keep the typed message).
  - Under the button: "✓ Identity matches profile Work · `<user.email>`", or, for a non-conforming repository, "Identity does not match profile Work." with **Fix repository identity** (without Expected / Found lines), or "No profile" (without a link). Amend then stays disabled and the core also refuses the action (`git log` unchanged).
  - The Description field has the same height bounded to 8 lines (about 160 px) and scrolls internally: **Amend `<sha>`** and the identity row remain fully visible, and the amend keeps all the lines.
  - Only the message changes: `git commit --amend --only --reset-author -F -` with no path (command `amend_message`, `amend_message` of the `git` crate). The commit keeps its parent and the files of `HEAD`, the index and the working tree are intact, and the original author is replaced by the profile's identity (author, committer and signature come from the local `.git/config`).
  - The rewritten commit is then selected, form pre-filled with its new message.
  - The form is decided at selection: a WIP row that appears while typing does not remove it, another selection makes it disappear. The last commit selected while there are changes is read-only (the Amend goes through **Amend last commit** of `WorkingChanges`). Another commit never has these fields.
  - Tests: `crates/git/tests/commit.rs`, `src-tauri/tests/commit_guard.rs`, `src/lib/components/CommitDetail.test.ts`, `src/lib/screens/History.test.ts`, `e2e/amend-detail.spec.ts` (existing fixtures).

### Working tree watching

- The working tree is watched by the `notify` crate (FSEvents) on the repository and its `.git/`.
  - A burst of writes (100 ms of calm, 400 ms at most) gives a single re-read, and the interface receives the `working-tree-changed` event (payload `WorkingTreeChanged`) if the file list has changed, in under 1 s, without a gesture.
  - Octogit's own writes in `WorkingChanges` (Stage, Unstage, Discard, commit, amend, Stash, Pop, Apply) are not signaled, however slow the machine: their result is already displayed. When Git refuses one, the tree it leaves is signaled if it changed.
  - Nothing is signaled while a commit or an amend runs, hooks and signing included: a file changed outside Octogit meanwhile shows up with the result of the commit, or in under 1 s after its end when Git refuses it.
  - The same watching compares the content of `.git/config` after each burst and sends the `repo-config-changed` event (payload `RepoConfigChanged`, the repository path) when it has changed; the interface then re-reads the identity mismatch (`get_identity_mismatch`), as it does when returning to the window.
  - In `pnpm dev:web`, the bridge launches an `octogit-bridge watch_working_tree <repository>` process per page (stream `/__bridge-events/working-tree-changed`) that plays the role of the Tauri events: a payload without `tree` is `repo-config-changed`.

## Branch sidebar

- `BranchSidebar` shows its sections in the fixed order Local, Worktrees (see [Worktrees](worktrees.md)), `origin`, the other remotes in alphabetical order, Tags, Stashes.
  - Names are grouped by path into expandable folders (`feat/ui/x`: folder "feat · 3" containing folder "ui · 1"), with the count of all the refs below; at each level, folders come before names.
  - Only the folders are sorted alphanumerically, ignoring case; all the other items (local and remote branches, tags, stashes) go from most recent to oldest (date of the commit pointed to, by name on equal dates), the current branch in its place in that order. A folder does not take the date of its most recent item. Stashes are not grouped.
  - Folders are expanded by default; a click collapses or expands them.
- The state of the folders is remembered per repository in `repositories.json` (field `collapsed_folders`: repository path, then `section:path` keys of the collapsed folders), written on every click; a write failure is ignored. The file is at `version` 6 (see graph width above); versions 1 to 5 are migrated on read (versioned examples in `crates/store/tests-data/`).
- Each `BranchSidebar` section takes the height of its rows (a folder row counts as one row), 8 rows at most: beyond that, it scrolls on its own.
  - This default height is computed when the repository is opened, then frozen (a fetch that adds a branch does not change it; reopening the repository recomputes it).
  - The current branch is brought into view on opening. An empty section shows only its header.
- The bottom edge of a section is dragged with the mouse (the height follows the pointer, written at the end of the drag) or set from the keyboard (role `separator`, focusable, up and down arrows: one row per press). A double-click on this edge returns to the default height, recomputed on the rows present.
  - A click on a section's header collapses it (header only) or expands it, written immediately.
  - Collapsing a section or a folder removes no ref from the graph.
- Section heights and collapsing are global (shared by all repositories), in `preferences.json`: `section_heights` (height in pixels per section identifier: `local`, `worktrees`, `remote:<name>`, `tags`, `stashes`; absent means the default height) and `collapsed_sections` (identifiers of the collapsed sections), with `hidden_columns` and `column_widths` (column widths: see above).
  - The file is at `version` 9 (`sync_action`: see "Automatic fetch" in [fetch](fetch.md); `theme`, `dark_palette`, `light_palette` and `halo`: see "Theme" in [appearance and keyboard](appearance-and-keyboard.md); `column_widths`; `diff_layout`); versions 1 (columns only) to 8 are migrated on read (versioned examples in `crates/store/tests-data/`). A write failure is ignored.
- The button at the top of `BranchSidebar` collapses the panel into a strip with one icon per section (Local, Worktrees, each remote, Tags, Stashes; the section name is the tooltip and the accessible label); the strip's button restores it. No keyboard shortcut collapses it. The state is global (all repositories), written on click in `preferences.json` (`panel_collapsed`).
- With the panel collapsed, a click on an icon opens the section in a floating pane placed over the graph (the graph neither moves nor changes size), with the same gestures as the panel.
  - Esc (focus returns to the icon) or a click outside the pane closes it, as does a checkout launched from the pane (focus also returns to the icon).
  - A checkout launched from the expanded panel neither closes nor collapses anything.

## Checkout

- Checkout of a branch (never a detached HEAD: `git switch`, which refuses to detach). Four gestures, all available from the keyboard too:
  - double-click (or Enter) on a local branch or an `origin/…` of `BranchSidebar`;
  - double-click on the `RefLabel` of a branch in the graph;
  - choice in the branch selector of the `History` header (button "Switch branch : `<current>`", list filterable by what is typed, arrows and Enter);
  - right-click (menu key or Shift+F10) › Checkout of the `RefContextMenu`.
- Compatible modifications keep their staging state.
  - If Git refuses (modifications that would be overwritten), nothing changes and an error `Toast` is shown, without "Details" (Octogit message, no Git command launched; closed only by its button; no success `Toast` for a successful checkout): "Commit or stash your changes before switching branches." A checkout that Git accepts by carrying the modifications over is never blocked. For Git's other refusals: see "Git errors".
  - Tags and stashes have no checkout gesture.
- Checkout of an `origin/<b>`:
  - without a local `<b>`, it is created on the same commit and tracks `origin/<b>` (0 / 0);
  - with a local `<b>` on the same commit, it is that branch's checkout, creating or moving nothing;
  - with a local `<b>` on another commit (behind, ahead or diverged, tracking or not, current or not), `<b>` is reset to `origin/<b>` (with tracking) and checked out, with no dialog and no `Toast` (`git switch --track -C`). Commits of `<b>` absent from the remote are only left in the reflog. Modifications that would be overwritten refuse it as above, even when `<b>` is current: no branch moves. The remote is the one the repository already knows (no fetch first);
  - the checkout of the local `<b>` itself never moves it.
  - No checkout creates a commit or pushes.
- Rust side: `crates/git/src/checkout.rs` (`checkout`), command `checkout_repository` (returns the re-read repository), tests in `crates/git/tests/checkout.rs` on `fixtures/refs.sh` (the cases it does not cover are built in the tests, no script added).

## Creating and renaming branches

### Create a branch

- Create a branch (never a detached HEAD, no remote branch tracking, no commit, nothing pushed). Two gestures, all available from the keyboard too:
  - the Branch button of `Toolbar` (button of line 2, between Push and Stash; disabled without a current branch, or during an operation with "Operation in progress." as tooltip) creates on the tip of the current branch;
  - "Create branch here" (right-click, menu key or Shift+F10 on a commit row of the graph: the commit's `RefContextMenu`; button of `CommitDetail`) creates on that commit.
- An inline input field takes the place of the labels of the commit's row: Enter creates the branch and makes it current (as "Not published"), Esc closes it without creating anything (focus returns to the originating gesture).
- The name is checked while typing: "Branch develop already exists." (name of a local branch) or "Invalid branch name." (refused by Git: `feature graph`, `feature..x`…) is displayed under the field and Enter has no effect while a message is displayed; Enter re-checks the name before creating.
  - A name equal to that of an `origin/…` without a local branch is accepted: the created local branch does not track it.
  - A name longer than the refs column widens the field over the graph, the column keeps its width (180 px by default, or the set one).
- If Git refuses (modifications that would be overwritten when creating on another commit), nothing changes and an error `Toast` without "Details" is shown ("Commit or stash your changes before switching branches."; no branch created; no `Toast` when creation succeeds; other refusals: see "Git errors").
- Identity blocking: never (no commit is created).
- The field is the "inline input" state of `RefLabel` (Rename and Create tag will reuse it).
- Rust side: `crates/git/src/branch.rs` (`check_branch_name`, `create_branch`: `git check-ref-format` then `git switch --no-track -c`), commands `check_branch_name` and `create_branch_repository`, tests in `crates/git/tests/branch.rs` on `fixtures/refs.sh`, e2e in `e2e/branch.spec.ts` (no fixture added).

### Rename and delete a local branch

- Rename and delete a local branch (menu of a local branch: Checkout, Merge, Rebase, Rename, "Delete local"; an `origin/…` has neither Rename nor "Delete local").
  - Rename (right-click, menu key or Shift+F10 on the graph label or on the `BranchSidebar` row) opens the inline input: the field, filled with the current name, takes the place of the labels of the tip's row in the graph, or the branch's row in the sidebar when the gesture comes from it.
  - Same messages and rules as creation ("Branch develop already exists.", including for the current name, "Invalid branch name.", Enter has no effect while a message is displayed); Esc closes without renaming anything and returns the focus.
  - Enter runs `git branch -m`: the tracking link is kept (`feature/lanes` still tracks `origin/feature/graph`), `origin/…` and `origin` do not move, the renamed current branch stays current, no commit.
- "Delete local" is disabled on the current branch (dimmed entry `aria-disabled`, no added text; the reason "Current branch cannot be deleted." is a `role="tooltip"` tooltip on hover and on keyboard focus, no shortcut).
- During a merge, a rebase, a cherry-pick or a revert in progress, Checkout, "Create branch here", Rename, "Delete local" and "Delete from origin" of the `RefContextMenu`, the branch selector of the `Toolbar` and the Checkout and "Create branch here" buttons of `CommitDetail` are likewise dimmed (`aria-disabled`, focus kept) with "Operation in progress." as tooltip (component `ReasonTip`).
- A Git refusal (including an unreachable `origin`) for a checkout, a creation, a Rename, a "Delete local" or a "Delete from origin" is a one-line error `Toast` with "Details" (raw Git output), closed only by its button; no `Toast` for a success, a confirmation or an inline-input message.
- "Delete local" first reads the plan (read-only):
  - if all the branch's commits are in the current one, deletion happens without confirmation;
  - otherwise a confirmation "feature/graph has 3 commits not merged anywhere. Delete anyway?" (commits carried by no other local or remote branch; tags and stashes do not count) or "feature/graph is not merged into feature/profiles (merged into origin/develop). Delete anyway?" (the first ref that carries all the commits: local ones first, then remote ones, in alphabetical order; the upstream counts like the others), with Cancel (focus, Esc) and "Delete local".
  - The deletion is `git branch -D`; `origin/…` is never touched.
  - If the plan or the deletion fails, the repository is read again: a branch already deleted outside Octogit leaves the graph and the sidebar without a `Toast`; if it is still there, the refusal is shown.
- Rust side: `crates/git/src/branch.rs` (`rename_branch`, `plan_delete_branch`, `delete_branch`), commands `rename_branch_repository`, `plan_delete_branch` and `delete_branch_repository`, tests in `crates/git/tests/branch.rs`.
- Fixture `fixtures/branch-delete.sh <folder>`: starts from `refs.sh`, `feature/profiles` tracks `origin/feature/profiles`, `wip/lanes` (3 commits with no other carrier) and `topic/remote-work` (on `origin/develop`); e2e in `e2e/branch-manage.spec.ts`.

### Delete a branch on `origin`

- Delete a branch on `origin`: "Delete from origin" in the menu of an `origin/…` (graph or `BranchSidebar`), after Checkout, integration, Cherry-pick and Revert, always confirmed.
  - The confirmation (title "Delete feature/graph from origin?", focus on Cancel, Esc) changes nothing. It adds "Local branch feature/graph is kept and will no longer track it." when a local branch tracks the branch (several: "Local branches a and b are kept…", tracking is removed from all of them; the name of a renamed local branch follows the configuration `branch.<name>.remote` and `.merge`, not the name).
  - The entry exists only on a ref of `origin` (not of another remote).
- Confirming runs `git push --no-recurse-submodules origin --delete refs/heads/<branch>`:
  - never a tag of the same name;
  - refused without launching anything if `refs/remotes/origin/<branch>` does not exist;
  - `git ls-remote --exit-code` first, to fail if the branch is already absent from `origin`;
  - then re-reads the repository even if local cleanup fails.
- Result: the branch disappears from `origin` and from the graph, no local branch is deleted or moved, HEAD stays on its branch, no commit, and the local branches that tracked it no longer have tracking (`git branch --unset-upstream`) and show "Not published" (in `BranchSidebar`, any local branch without tracking shows it, including a never-published branch: Git does not distinguish the two).
- When the identity is non-conforming or "No profile" (S-91), the entry stays active, without dimming or tooltip.
  - Choosing it, by click or keyboard, opens no confirmation and a single error `Toast` gives Push's reason ("Identity does not match profile Work." or "No profile"), without "Details", until it is closed.
  - The `ensure_conform` guard also refuses on the Rust side before any subprocess: `origin` stays unchanged. Checkout, Rename and "Delete local" remain available.
- `origin` unreachable or branch already absent: generic one-line message ("Delete from origin failed."), nothing has changed.
- Rust side: `crates/git/src/branch.rs` (`plan_delete_remote_branch`, `delete_remote_branch`), commands `plan_delete_remote_branch` (read-only) and `delete_remote_branch_repository`, tests in `crates/git/tests/branch.rs` and `src-tauri/tests/identity_block.rs`; e2e in `e2e/branch-remote-delete.spec.ts` (fixture `fixtures/branch-delete.sh`, no new fixture).

## Diffs and staging

### DiffView in commit mode

- A click on a file of `CommitDetail` opens `DiffView` (commit mode, read-only) in place of the graph: diff of the file in that commit, relative to the first parent (empty tree for a root commit).
  - A rename is a single file under its new path, diffed from the old content to the new, with the → "Renamed" icon at the top; the working and staged modes do the same for a staged rename, an unstaged move staying "Untracked".
  - Unified by default, or side by side via the segmented control. The choice is global (all repositories) and kept in `preferences.json` (field `diff_layout`: `unified` or `split`; absent: unified; the file goes to `version` 8, versions 1 to 7 are read without loss).
  - Added and deleted lines are marked "+" and "−" (not by color alone).
  - Changed words: when an added line replaces a removed one (same rank in the block, the line facing it side by side), the removed words are highlighted in the red line and the added words in the green line, with a stronger background of the same color (30% of `success` or `danger` over the line's 18%).
    - A changed word or identifier is highlighted whole (`getUser` → `getUsers`), a changed punctuation mark or space alone, indentation included. Accented words, non-Latin words and emoji are never cut.
    - No highlight on a line only added or only removed, on a line almost entirely rewritten (40% or less in common), or when either line has more than 1,000 characters. In a diff with more than 10,000 highlighted parts (runs of changed words, punctuation or spaces), a pair keeps its highlights only if neither line has more than two: each part is a page element, and hundreds of thousands of them freeze or crash the view. A collapsed diff gets its highlights after **Show diff**.
    - The highlight is the same side by side and unified, and copied text stays exactly the text of the line.
    - Computed in the interface, in `src/lib/changedWords.ts`, from the lines the core returns: line ranks, and so staging, do not depend on it.
  - Syntax colors: keywords, strings, numbers and constants, functions, types and tags, and comments each have their color (tokens `--syntax-*`), the rest of the code stays in `ink`.
    - The language comes from the file name (`languageOf` in `src/lib/syntax.ts`: extension, or whole name such as `Dockerfile`). Any other file shows as plain text.
    - A removed line is colored from the old version of the file, an added line from the new one. An unchanged line follows the new version when unified, and the version of its side when side by side.
    - A changed word keeps its stronger background and is written in `ink`.
    - The text shows first, the colors come after it without moving anything. If coloring fails, the diff stays in plain text, without a message.
    - No color in a diff of more than 5,000 lines shown by **Show diff**, nor on a line of more than 1,000 characters.
    - The grammars (Shiki) ship with the application: nothing is downloaded. How it works: `docs/architecture.md`, "Coloration syntaxique".
  - "File i / n" framed by Previous file / Next file (disabled at the first and last file of the commit's list).
  - **Opening position** (all modes): a diff opens on its first block (a run of consecutive changed lines), with 3 lines above it, or at the top or bottom limit of the file. It never shows the top of the file first and then jumps. Same after Previous file, Next file and **Show diff**.
  - **Previous hunk / Next hunk** (all modes) frame "Hunk i / n" on the second line of the header, right under "File i / n". Each aligns the neighboring block the same way, and is disabled when there is none in its direction.
    - "Hunk i / n" is the block that was aimed at, even if the end of the file keeps it from being aligned. After a scroll by hand, it is the first visible block, or else the last one above, or else 1; the buttons then start from the visible area. A screen reader announces the new rank (`aria-live="polite"`).
  - **Overview band** (all modes, `DiffOverview`): a 16 px strip at the right edge stands for the whole height of the diff. Removed lines are marked in `danger` on its left half, added lines in `success` on its right half, at least 2 px high; a frame shows the visible part.
    - A click brings that place on screen, a drag scrolls continuously. The band replaces the vertical scrollbar; wheel, trackpad and keyboard scroll as usual. Side by side, one band serves both sides.
    - It is hidden from the keyboard and from screen readers, which have the hunk buttons.
  - Switching between unified and side by side keeps the same line of code at the top. The arrival of the syntax colors does not move the diff.
  - A file only added or deleted opens on line 1, with "Hunk 1 / 1" and a band marked all along. A binary file, a collapsed diff and "No more changes in this file" have no hunk buttons, no counter and no band. A file renamed without any change has a band without marks, and no hunk buttons.
  - How positions are computed: `docs/architecture.md`, "Diff ouvert dans `History`".
  - Added or deleted file: a single side.
  - Binary file (null byte, like Git): "Binary file · 7 B → 11 B. No text diff.", without content (Stage file stays available in working and staged modes).
  - Diff of more than 5,000 lines (the number of lines `DiffView` would display): collapsed, without rendering any line, with "Diff too large to display (6 214 lines)." and a **Show diff** button that displays it on demand (collapsed again when changing file), Stage file staying available in working and staged modes; at 5,000 lines or fewer, direct display.
- **Place** (all modes): `DiffView` takes the area of the graph only. `Toolbar`, `BranchSidebar` and the right panel keep their place and size and stay usable with the mouse and the keyboard; the graph stays mounted underneath, hidden and inert.
  - The header has two lines, so that every button fits in a 1,280 × 720 window with both panels open. If needed, the commit title is cut at its end (`TruncatedText`) and the path in its folders (`FilePath`), whole in a tooltip on hover and on focus; the tooltip stays while the mouse is over it, and Esc closes it before the diff.
  - A line of code that is too long scrolls horizontally inside the diff area.
- **Open file** (all modes): marked in the list of the right panel (`aria-current`, background and left bar). A click on another file shows it without going back to the graph, also between "Unstaged" and "Staged"; Previous file / Next file move the mark.
- **Closing** (all modes):
  - Esc or "Back to graph" brings the graph back with the same selection and scroll position. Esc first closes an open menu, selector, dialog or flyout; in a text field it first gives the focus back to the diff and keeps the text.
  - Selecting another row of the graph closes the diff and shows that row: a search result, or a click on a local or `origin/…` branch of `BranchSidebar` (which, without an open diff, only selects the receiving branch). A tag or a stash of `BranchSidebar` has no click, only its menu.
  - Also closed by: another repository or worktree, a name typed in the graph (Branch, Create branch here, Create tag, Rename), a full screen (`ProfileSettings`, `ConflictResolver`, `InteractiveRebase`), and the replacement of the displayed commit (Amend, here or in a terminal). An automatic fetch does not close it, unless it is the first to read a local rewrite made in a terminal: a local branch that moved and whose former tip left the graph (`rewrittenLocally` of `src/App.svelte`). A missing tip alone proves nothing, since a branch older than `COMMIT_LIMIT` has no node. Limit: `RepositoryView` does not carry a detached HEAD, so an Amend made on one in a terminal and first read by an automatic fetch leaves the diff open.
  - While a diff is open, ↑ and ↓ do not change the selection of the graph.
- **Focus** (all modes): Page Down and Page Up scroll the diff as soon as it opens, without a click. The browser only scrolls the focused element or its ancestors, so the focus must be on `.scroller`, not on the "File diff" region around it. The region has it while the diff is read, then `.scroller` takes it from the region only (`takeFocus` in `DiffView.svelte`), never from another element such as the right panel. When another file or another reading replaces `.scroller` while it is focused, the focus stays in the diff.
- The diff is read with `gix` (feature `blob-diff`, Myers algorithm) in `crates/git/src/diff.rs` (`read_file_diff`), command `commit_file_diff`; no staging from commit mode (read-only).
- Tests: `crates/git/src/lib.rs`, `src/lib/screens/DiffView.test.ts`, `src/lib/screens/DiffViewWorking.test.ts`, `src/lib/screens/DiffViewHunks.test.ts`, `src/lib/diffMap.test.ts`, `src/App.diff.test.ts`, `src/lib/changedWords.test.ts`, `src/lib/screens/DiffViewSyntax.test.ts`, `src/lib/syntax.test.ts`, `src/lib/syntaxGrammars.test.ts`, `src/lib/keepTextSelection.test.ts`, `e2e/syntax.spec.ts`, `e2e/diff-view.spec.ts`, `e2e/diff-in-place.spec.ts`, `e2e/diff-hunks.spec.ts`, `e2e/big-diff.spec.ts`, `e2e/changed-words.spec.ts`, `e2e/contrast.spec.ts`.

### DiffView in working and staged modes

- A click on a file of `WorkingChanges` opens `DiffView` in **working** mode (unstaged file: working tree against index; an untracked file is a complete addition) or **staged** mode (index against `HEAD`), always unified, in place of the graph (the WIP row stays selected). Place, mark of the open file and closing: see "DiffView in commit mode".
  - Header: **Stage file** / **Unstage file**, **Stage selected lines** / **Unstage selected lines** (disabled without a chosen line) and "File i / n" among the files of the clicked group (Previous file / Next file).
  - Each block (consecutive modified lines) has its "Hunk k / n" bar with **Stage hunk** / **Unstage hunk**.
  - Opening position, Previous hunk / Next hunk and overview band: as in commit mode. The Stage or Unstage buttons of the header are to the left of the hunk buttons.
  - After **Stage hunk** / **Unstage hunk**, the diff aligns on the first block left below, or on the first block of the file. Stage or Unstage selected lines, a refusal by Git and a re-read after a change of the working tree keep the scroll position.
  - Changed words are highlighted, and the code is colored, by the same rules as in commit mode.
  - Lines are chosen in the margin (checkbox to the left of the numbers): click or drag, Shift+click to extend from the last chosen line, and from the keyboard (Enter or Space toggles the focused line, Shift+Enter extends).
  - A binary has only Stage file / Unstage file.
  - After each gesture, the core returns the re-read state: `WorkingChanges`, the WIP row and the diff update without waiting for the watching.
  - When a gesture takes the open file out of its list, the file that takes its place is shown, or the one just above if it was the last; the focus stays in `DiffView`. If the list is empty, the graph comes back with the WIP row selected and the focus goes to the file in the other list. "No more changes in this file" only remains for a file still listed without any changed line (pure rename).
  - The rest of a double-click never applies to the file shown after the first click, nor selects a row of the graph that came back.
  - If the open file leaves its list through a gesture made outside `DiffView` (Commit, Stage all, Unstage all, Discard, terminal), the diff closes. If it stays in the list, its diff is read again and "File i / n" follows the list.
  - Esc (or "Back to graph") returns to the graph with the WIP row selected.
- Rust side: `crates/git/src/diff.rs` (`read_working_diff`) and `crates/git/src/stage.rs` (`stage_file`, `unstage_file`, `stage_lines`, `unstage_lines`: the index's new content is computed line by line then written by `git hash-object -w` and `git update-index --cacheinfo`, without a patch; `discard_file`), commands `working_file_diff`, `move_file`, `move_lines` (lines are designated by their rank in the diff; a block is the set of its lines) and `discard_file`.
- Tests: `crates/git/tests/stage.rs`, `src/lib/screens/DiffViewWorking.test.ts`, `src/lib/screens/DiffViewHunks.test.ts`, `src/lib/components/WorkingChangesFiles.test.ts`, `e2e/stage-lines.spec.ts`, `e2e/diff-hunks.spec.ts`, `e2e/changed-words.spec.ts`.

## Discard

### Discard this file

- **Discard this file**: right-click (menu key or Shift+F10) on a file of "Unstaged" or "Staged" in `WorkingChanges` opens the `RefContextMenu` menu, with the single entry "Discard this file" (without "Unstage"), then a confirmation (`DiscardDialog`, Cancel focused, Esc cancels) that names the file: "Discard command.rs?", the sentence for the case, then "This cannot be undone.".
  - Tracked file in "Unstaged": "Unstaged changes will be lost.", it gets the index's content back (`git restore --worktree`, the staged part is kept).
  - Untracked file: "ProfileBadge.svelte will be deleted." (`git clean --force`).
  - File in "Staged": the index and the working tree return to `HEAD` (`git restore --source=HEAD --staged --worktree`) and the confirmation says "Staged and unstaged changes will be lost." (modified or deleted then staged).
  - A file added to the index, or in a repository without commits, is removed from the index (`git rm --cached`) then deleted from disk: "Toast.svelte will be deleted.".
  - A staged rename is undone on both its paths (the new one disappears, the old one comes back from `HEAD`): "The rename and its changes will be lost.".
- Cancelling changes nothing; there is no Undo. Command `discard_file(path, file, staged)`.
- If Git refuses the Discard, the dialog closes and a one-line error `Toast` with "Details" is displayed (no more error in `DiscardDialog`); on success, no `Toast`.
- A Discard that empties the tree with the WIP row selected removes it and selects the last commit in under 1 s.
- During an operation in progress (merge, rebase, cherry-pick, revert, Pop or Apply conflict), the "Discard this file" entry of any file (staged, unstaged, untracked) stays displayed, dimmed (`aria-disabled`), with the tooltip "Operation in progress."; neither click nor Enter opens `DiscardDialog`. It stays active despite a non-conforming identity or "No profile".

### Discard all

- **Discard all**: header button of `WorkingChanges` (small, `danger`, trash icon, no text, accessible name and tooltip "Discard all changes"), separate from the Commit button.
  - It opens `DiscardDialog` ("all" variant): "Discard all changes?", the count of distinct files ("2 staged, 1 unstaged and 1 untracked files will be lost. Untracked files will be deleted. This cannot be undone."; a file staged then modified again counts once, as "staged"; only the non-zero types are listed, singular handled, the sentence about untracked files appears only if there are any), Cancel focused (Esc cancels) and **Discard all** (`danger`).
  - It runs `git reset --hard HEAD` then `git clean -fd` (without `-x`: ignored files remain); in a repository without commits, `git rm -r --cached --quiet` on the staged files then `git clean -fd`.
  - The tree is clean, the WIP row disappears and the last commit is selected (repository without commits: the WIP row stays selected on "Working tree clean.").
- Dimmed with "Nothing to discard." on a clean tree and with "Operation in progress." during an operation in progress (this reason comes first); active despite a non-conforming identity or "No profile".
- A Git refusal closes the dialog then displays an error `Toast` with "Details"; on success, no `Toast`; no Undo.
- Tauri command `discard_all(path)`, core `discard_all` (`crates/git/src/stage.rs`), count `src/lib/discardCount.ts`.
- Tests: `crates/git/tests/discard_all.rs`, `src/lib/discardCount.test.ts`, `src/lib/components/DiscardDialog.test.ts`, `src/lib/components/WorkingChanges.test.ts`, `src/lib/components/RefContextMenuFile.test.ts`, `src/App.busy.test.ts`, `e2e/discard-all.spec.ts`, `e2e/identity-gestures.spec.ts`.

## Stash, Pop, Apply, Drop

- **Stash, Pop, Apply, Drop**: `StashButtons`: two buttons on line 2 of the `Toolbar` (labels "Stash" and "Pop").
  - **Stash** opens a "Stash message" field (optional); Enter stashes (`git stash push --include-untracked`, empty message: Git's default name), Esc or Cancel closes without doing anything.
  - The tree becomes clean (untracked files included), the WIP row disappears, the last commit is selected, and the stash appears in `BranchSidebar` and the graph.
  - Stash is disabled, with its reason in a tooltip, on a clean tree ("Nothing to stash."), without a commit ("No commit yet") and during an operation in progress ("Operation in progress.").
  - **Pop** applies then removes the stash whose row or node is selected in the graph, otherwise the latest; disabled without a stash ("No stash to pop."). Pop and Apply put everything back as unstaged (no `--index`).
  - Right-click (menu key or Shift+F10) on a stash of `BranchSidebar`, its label or its node: Apply (the stash stays in the list), Pop and Drop. Drop opens `DropStashDialog`, which names the stash ("Drop stash@{0}?", Cancel focused, Esc cancels) and removes it from `git stash list` after confirmation.
- A Pop or an Apply in **conflict** is not an error: the stash stays in the list, `WorkingChanges` flags each file with the ⚠ icon (tooltip "Conflict"), the word "Conflict" and a count ("1 file in conflict"), and `ConflictResolver` opens with `OperationBanner` (Abort and Done, see "Merge and rebase": S-41 below).
- A Git refusal of a Stash, a Pop, an Apply or a Drop (local modifications that would be overwritten…) is a one-line error `Toast` with "Details" (raw Git output), which closes only through its button; the Stash field stays open, the Drop dialog closes. No error line in the `Toolbar` or under the header, and no `Toast` when the gesture succeeds (the result is read in the graph, `WorkingChanges` and `BranchSidebar`).
- Core: `crates/git/src/stash.rs` (`stash_push`, `stash_pop`, `stash_apply`, `stash_drop`, stash name validated as `stash@{n}`), commands `stash_changes`, `pop_stash`, `apply_stash`, `drop_stash` that return the re-read tree and repository.
- Tests: `crates/git/tests/stash.rs`, `src/lib/components/StashButtons.test.ts`, `DropStashDialog.test.ts`, `e2e/stash.spec.ts`.

## Reset

### Soft and Mixed

- **Reset Soft and Mixed**: right-click (menu key or Shift+F10) on a commit of the graph, a local branch or an `origin/…` (`BranchSidebar`, label, node) opens `RefContextMenu`, which offers "Reset `<current branch>` to here ›" (unfolded under the entry; ArrowRight opens it, ArrowLeft closes it). Three modes, each followed by a line:
  - "Soft — keep changes staged" (`git reset --soft`: the current branch points to the designated commit, the working tree is unchanged, the changes of the removed commits are added to the index);
  - "Mixed — keep changes unstaged" (`git reset --mixed`: the index is emptied, the changes stay in the tree, those of the files added by the removed commits as untracked files);
  - "Hard — discard everything…", which opens `ResetHardDialog`.
- Soft and Mixed run immediately, without a dialog (a Git error is an error `Toast` with "Details" for the raw output, with no success `Toast`); on an `origin/…`, the local branch joins the same commit (ahead / behind at 0 / 0 if it tracked that `origin/…`).
- No commit is created, no other ref moves, nothing is pushed: no identity blocking (non-conforming repository or "No profile": the entries stay active).
- It goes through the same guard as stash (one gesture at a time, never during a fetch of the same repository); a Git refusal is displayed in one line under the header. No Undo.
- Without a current branch (detached HEAD, S-52), "Reset to here ›" stays displayed, disabled with "No current branch." (neither click, nor Enter, nor ArrowRight opens it, `ResetHardDialog` cannot open), and `reset_branch` and `reset_hard` refuse "No current branch." on the Rust side (`ensure_on_branch` of `src-tauri/src/working_tree.rs`, after "Operation in progress."), repository unchanged; on a merge commit the submenu stays available.
- Core: `crates/git/src/reset.rs` (`reset_branch`, `ResetMode`), command `reset_branch` that returns the re-read tree and repository.
- Tests: `crates/git/tests/reset.rs`, `src/lib/components/RefContextMenu.test.ts`, `e2e/reset.spec.ts` (`fixtures/wip.sh`, `fixtures/pull.sh`).

### Hard

- **Reset Hard**: "Hard — discard everything…" opens `ResetHardDialog` without changing anything: title "Hard reset `<branch>` to `<abbreviated SHA>`?", then "2 commits and 3 modified files will be lost." (always both types, e.g. "0 commits and 3 modified files will be lost."; singular handled) and two lists: the commits removed from the current branch (abbreviated SHA, summary) and the modified tracked files, staged or not (status icon, path). Untracked files do not move and are not listed. With nothing to lose, the dialog opens with "Nothing will be lost: no commits or modified files.".
- **Hard reset** runs `git reset --hard`: the branch, the index and the tracked files take the state of the designated commit, untracked files remain; the button cannot be relaunched during execution and a Git refusal is displayed in one line in the dialog. Cancel or Esc closes without changing anything.
- Same guard as stash, no identity check (non-conforming repository or "No profile": Hard stays available), nothing is pushed, no Undo.
- If already-pushed commits were removed, `PushButton` then asks for a second click to force push (label "Push" at rest, detection by the reflog, unchanged).
- Core: `crates/git/src/reset.rs` (`reset_hard_loss` read-only, `reset_hard`), commands `preview_reset_hard` and `reset_hard`.
- Tests: `crates/git/tests/reset.rs`, `src/lib/components/ResetHardDialog.test.ts`, `e2e/reset.spec.ts`.

## Cherry-pick and revert

- **Cherry-pick and Revert**: right-click (menu key or Shift+F10) on a commit of the graph or on an `origin/…` (`BranchSidebar`, label, node): `RefContextMenu` offers **Cherry-pick** and **Revert**, before "Reset `<current>` to here ›"; `CommitDetail` has the **Cherry-pick** and **Revert** buttons (Lucide icon) next to Checkout and "Create branch here". For an `origin/…`, the commit picked is the one the ref points to; a local branch does not have these entries.
- No dialog, no confirmation: the current branch immediately receives a new commit (`git cherry-pick <commit>`; `git revert --no-edit <commit>`, Git's default message: "Revert "`<summary>`"" then "This reverts commit `<full SHA>`."), the graph shows it without changing screen.
  - Cherry-pick keeps the original author (name, address, date); Revert has the profile's identity as author; in both cases the committer is the identity of the local `.git/config` and the commit is signed if the profile signs (`git log -1 --format=fuller` confirms it).
  - No other ref moves, no remote changes, nothing is pushed.
- Non-conforming repository or "No profile" (S-91): Cherry-pick and Revert (menu and `CommitDetail`) stay active, without dimming or tooltip.
  - Launching them, by click or keyboard, is refused by a single identity error `Toast` ("Identity does not match profile Work." or "No profile"), without "Details", which takes precedence over all the other refusals of the gesture ("brings no changes", "Commit or stash…"); no commit is created.
  - The identity check is redone on the Rust side (`ensure_conform`).
- No success `Toast` (S-85): the result of a cherry-pick, a revert or a Soft, Mixed or Hard reset is read in the graph, and opening `ResetHardDialog`, then Cancel or Esc, emits none either; only refusals and errors emit one, never a message line near the header, and each `Toast` stays until it is closed.
- A cherry-pick without changes is cancelled by `--abort`: repository unchanged (no `CHERRY_PICK_HEAD`, `git log`, branches, index and tree identical), error `Toast` "`<abbreviated SHA>` brings no changes to `<current branch>`." without "Details" (the SHA is that of the resolved commit, including for an `origin/…`; Git's raw output is not in the message; see "Git errors"); a revert without changes keeps "`<abbreviated SHA>` conflicts or brings no changes. Nothing was changed.".
- A conflict is not a refusal (S-40): the cherry-pick or revert stays in progress (`CHERRY_PICK_HEAD` or `REVERT_HEAD`, no commit created, `git status` in the terminal says so) and `ConflictResolver` opens; see "Merge and rebase" below for Continue and Abort. During an operation in progress these gestures are disabled (S-50, see below).
- With uncommitted modifications of tracked files (staged or not; untracked files do not count), the core refuses, changing nothing, before any subprocess that writes (after "Operation in progress." and the identity), with an error `Toast` without "Details":
  - "Commit or stash your changes before cherry-picking." and "… before reverting.";
  - likewise "… before merging.", "… before rebasing." for merge, rebase and Start rebase of the interactive rebase;
  - "… before pulling." for Pull;
  - "… before switching branches." for a checkout or "Create branch here" that Git would refuse to overwrite;
  - shared read `has_uncommitted_changes` of the `git` crate, guard `ensure_clean`.
  - With a modified tree, merge and rebase skip the checkout of the target branch, the refusal comes first.
  - The checkout refusal targets only Git's "would be overwritten" failure (subprocess in `LC_ALL=C`, hence independent of the language); any other Git failure: see "Git errors".
- **Inapplicable actions** (S-52): in detached HEAD, Cherry-pick, Revert and "Reset to here ›" of `RefContextMenu` (menus of a commit and of an `origin/…`) and the Cherry-pick and Revert buttons of `CommitDetail` (property `noBranch` read from `History`) are disabled with "No current branch." (S-85: dimmed control, `aria-disabled` and never `disabled`, no added text, reason in a `role="tooltip"` tooltip on hover and on keyboard focus, never by color alone; no shortcut launches them).
  - On a merge commit, Cherry-pick and Revert are likewise disabled with "Merge commits cannot be cherry-picked or reverted." as tooltip (`RefContextMenu`: the menu's commit or the commit the `origin/…` points to, number of parents read from the `out` segments of the graph row by `src/lib/graphParents.ts`, without a new read; `CommitDetail`: `detail.parents`), the Reset submenu staying available.
  - During a merge, a rebase, a cherry-pick or a revert in progress, Soft, Mixed and Hard of the Reset submenu are dimmed with "Operation in progress." as tooltip, with no added text.
  - Order of reasons: "Operation in progress." (no reason displayed for Cherry-pick and Revert), then detached HEAD, then merge; the identity is no longer one (S-91).
  - The core also refuses, before any Git subprocess and with nothing changing: `cherry_pick_checked` and `revert_checked` ("No current branch." by `ensure_on_branch`, then "Merge commits cannot be cherry-picked or reverted." by `octogit_git::refuse_merge_commit`, `gix` read of the resolved commit's parents, before the identity), `reset_branch` and `reset_hard` ("No current branch.").
  - Tests: `src-tauri/tests/inapplicable_guard.rs`, `crates/git/tests/cherry_pick.rs`, `src/lib/components/RefContextMenuInapplicable.test.ts`, `CommitDetail.test.ts`, `src/lib/graphParents.test.ts`, `e2e/inapplicable.spec.ts` (fixture `fixtures/inapplicable.sh <folder>`: `feature/profiles` current with "Merge side" (merge commit) in the middle of its history, a root commit, `hotfix` whose "Add shared notes" is already on the current branch (cherry-pick without changes), `side`, and `origin/release` on the merge; detached HEAD is built in the test by `git checkout --detach`).
- Same guard as stash (one gesture at a time, never during a fetch of the same repository).
- Core: `crates/git/src/cherry_pick.rs` (`cherry_pick`, `revert`), commands `cherry_pick` and `revert` that return the re-read tree and repository.
- Tests: `crates/git/tests/cherry_pick.rs`, `src-tauri/tests/cherry_pick_guard.rs`, `src/lib/components/RefContextMenu.test.ts`, `CommitDetail.test.ts`, `e2e/cherry-pick.spec.ts` (`fixtures/pull.sh behind`).

## Merge and rebase

### Merge and rebase from the menu

- **Merge / rebase (menu)**: a click on a branch (`BranchSidebar` or `RefLabel`) selects it as the receiving branch (mark `▸` and `aria-pressed`, not color alone); a new click on the same one deselects it, and the selection clears when the repository changes. Without a selection (or if the branch has disappeared), the current branch receives.
  - Right-click on the source (branch, `origin/…`): "Merge `<source>` into `<receiver>`" and "Rebase `<receiver>` onto `<source>`", after Checkout; on a commit without a branch: "Rebase `<receiver>` onto `<sha7>`" alone. Nothing is offered on the receiving branch itself nor if an `origin/…` receives.
  - Choosing an entry first checks out the receiving branch if it is not current (a refusal or a confirmation stops there); the operation then runs immediately, without a dialog (`integrate` of `src/App.svelte`, commands `merge_branch` and `rebase_branch`, module `crates/git/src/integrate.rs`, `git` as a subprocess).
- **Merge**: always a merge commit (`--no-ff`, never a fast-forward, even if the receiving branch is an ancestor of the source), Git's default message ("Merge branch 'develop' into feature/profiles"), without editing.
- **Rebase**: the receiving branch's commits are replayed on top of the source (branch, `origin/…` or commit without a branch), with their message and author, linear history; if those commits were pushed, `PushButton` keeps "Push" at rest and asks for a second click to force push (branch reflog), nothing is pushed.
- In both cases the author and committer of the new commit (merge) or the committer of the replayed commits are the identity of the repository's profile, signed if the profile signs (non-conforming identity or "No profile": refusal by a single identity error `Toast`, without "Details", before the checkout, the check for uncommitted modifications and "Already up to date." (S-91), nothing is created); the source and the remote branches do not move.
- If the receiving branch already contains the source (merge) or is already on top of the target (rebase), "Already up to date." is displayed as a plain `Toast` (without "Details", closed by its button, disappears on its own) and nothing changes.
- The refusal for uncommitted modifications ("Commit or stash your changes before merging." / "… before rebasing.", without "Details") and a Git error ("Merge failed: …" / "Rebase failed: …", with "Details" for the raw output) are error `Toast`s that stay until closed. A merge or a rebase that succeeds, or stops on a conflict, displays no `Toast` (the result is read in the graph, `emit` of `integrate` in `src/App.svelte`).
- On a dimmed Merge or Rebase entry, "Operation in progress." is a tooltip on hover and on focus, with no added text; the identity no longer dims the entry (S-91).
- Tests: `src/lib/components/RefContextMenu.test.ts`, `BranchSidebar.test.ts`, `RefLabel.test.ts`, `src/lib/screens/History.test.ts`, `e2e/integrate-menu.spec.ts` (`refs`), `crates/git/tests/integrate.rs`, `src-tauri/tests/integrate_guard.rs`, `e2e/integrate.spec.ts` (`force-push`, scenario `pushed`).

### Merge in conflict (S-38)

- **Merge in conflict** (S-38): it stays in progress (`MERGE_HEAD`, no merge commit, `git status` in the terminal indicates the merge) and `ConflictResolver` opens over `History` (which stays mounted underneath). `merge_branch` returns an `OperationOutcomeView` outcome (`conflict` true) and no longer a refusal.
- The files are in three groups ("Conflicted · n", "Resolved · n", "Auto-merged · n", each file with a 16 px status icon and its tooltip: ⚠ "Conflict", ✓ "Resolved", and for an Auto-merged file its git status (pencil "Modified", + "Added", − "Deleted", → "Renamed"), read by `git diff --cached --name-status`).
- A selected conflicted file shows Ours and Theirs ("branch · sha7", tinted with their lane) and Result, an editable `textarea`:
  - "Take this block" (Take ours, Take theirs, Take both), "Take all ours / theirs" (only the blocks still to do);
  - the file path at the top of the bar;
  - "Conflict i / n" between an up and a down arrow (n = blocks of the file at opening, i = rank of the current block, the one Take acts on). The arrows walk every block, resolved or not, and stop at both ends, where the arrow is dimmed (`aria-disabled`) and keeps the focus. A ✓, read as "resolved", precedes the text when the current block is resolved;
  - next to it, the progress "2 / 3 resolved". A block is resolved when none of its marker lines is left in Result, by a Take or by hand;
  - lines of the blocks still to do highlighted in Ours and Theirs;
  - in Result's band the mention "editable · written to the file and staged on “Mark as resolved”", and "Marker lines remain" when only isolated marker lines are left.
- **Changing a choice**: on a block resolved by a Take, the Take buttons replace the previous choice and nothing else, even after an edit elsewhere in Result, then go to the next block to do (nowhere if none is left).
  - On a block resolved or edited by hand, they are dimmed (`aria-disabled`) with the tooltip "Edited by hand in Result."; undoing the edit opens them again: each block gets back the state it had, even after a deletion over several blocks. A block cut and pasted elsewhere in Result is still to do, with the same rank.
- **Overview band** (`DiffOverview`, shared with `DiffView`): one 16 px strip at the right edge, along Ours / Theirs and Result, stands for all the lines of Result. A block to do is marked in `warning` on the full width, a resolved one in `success` on the right half, at least 2 px high even without a line; a frame shows the visible part of Result.
  - A click on a mark makes its block the current one, like the arrows. A click elsewhere brings that place on screen and a drag scrolls the three areas, without changing the current block.
  - It replaces the three vertical scrollbars; the horizontal ones stay. It is hidden from the keyboard and from screen readers, which have the arrows.
  - Tests: `src/lib/components/ConflictPaneOverview.test.ts`, `e2e/conflict-overview.spec.ts`.
- **Scroll position** (S-105): when a conflicted text file is displayed (selection, or next file after Mark as resolved), Ours, Theirs and Result are scrolled so that their first visible line is the 3rd above the first line of the first conflict block (line 1 if the block starts before line 4) and "Conflict 1 / n" is displayed.
  - Scrolling one area (wheel, trackpad, keyboard, overview band) scrolls the other two by the same offset (common line height `--line` read by `getComputedStyle`, no wrapping).
  - The arrows of "Conflict i / n" align the three areas on the targeted block, even after keyboard input in Result.
  - After Take this block, the three areas jump to the next block still in conflict (further down, otherwise the first remaining above) and "Conflict i / n" takes its rank; if Result was edited by keyboard since the last Take (or since opening), nothing moves but the displayed rank is that of the next block, and the next Take re-aligns.
  - No jump when no block remains, after Take all ours / theirs, nor for a non-mergeable file.
- Syntax colors in Ours and Theirs: same languages and colors as `DiffView`, each side read from its own version of the file; Result stays plain text.
  - The text shows first, the colors come after it without moving anything; the lines of the blocks to do keep the background and the edge of their lane.
  - Plain text, without a message: a file of another type, a version of more than 5,000 lines (the other side keeps its colors), a line of more than 1,000 characters, or coloring that fails.
  - Tests: `src/lib/components/ConflictPaneSyntax.test.ts`, `src/lib/styles/contrast.test.ts`, `e2e/conflict-syntax.spec.ts`. How it works: `docs/architecture.md`, "Coloration syntaxique".
- Mark as resolved stays disabled as long as a `<<<<<<<`, `=======` or `>>>>>>>` line remains; it writes Result byte for byte (`textarea` returns `\n`: each line gets back the line ending it had, `restoreEndings`; a new line takes the file's most frequent one, so a file with mixed endings stays mixed, as closely as possible) then `git add`, the file moves to Resolved and the next conflicted file is displayed; when nothing is in conflict anymore: "✓ n resolved · m auto-merged".
- A non-mergeable file (binary, deletion on one side, renamed, symbolic link or file under a linked folder: never read or written through the link) is listed in Conflicted with its type, without Result (Keep ours, Keep theirs, Delete: see S-41 below).

### Finish or abort a merge in conflict (S-39)

- **Finish or abort a merge in conflict** (S-39): `OperationBanner` ("Merge in progress · develop into feature/profiles · 1 file left", Resolve, Abort merge, Continue merge) stays pinned at the top of `History`, `DiffView`, `ConflictResolver` and `ProfileSettings` as long as the merge is in progress; Resolve (absent in `ConflictResolver`) goes back to it with the resolutions already marked.
- **Back to graph** (or Esc) returns to `History`: the banner stays, the merge stays in progress.
- **Continue merge** is active only when no file is in conflict anymore: otherwise it stays displayed, dimmed (`aria-disabled`, keyboard focus kept), with no added text, with the tooltip "n files still conflicted." ("1 file still conflicted." in the singular) on hover and on focus (S-87).
  - It creates the merge commit (`git commit --no-edit`: Git's default message, author and committer of the profile's identity, signed if the profile signs), the banner disappears and `History` shows the commit (`git status` no longer indicates an operation).
  - Non-conforming repository or "No profile": Continue is disabled even when everything is resolved, with the reason ("Identity does not match profile Work." or "No profile"), also refused on the Rust side (`ensure_conform`); Abort stays active.
- **Abort merge** (`git merge --abort`) puts the branch, the index and the working tree back as before the merge; with at least one resolved file, a confirmation (`AbortMergeDialog`, Cancel focused, Esc cancels) names it ("Abort merge? 2 resolved files will be lost.", Auto-merged ones do not count), without a resolved file it acts immediately.
- During a merge, Commit and Amend of `WorkingChanges` are dimmed ("Merge in progress" as tooltip on hover and on focus, no message line, Cmd+Enter without effect) and the core also refuses `commit` and the amend.
- Commands `continue_operation` and `abort_operation` (`crates/git/src/operation.rs`, see S-40 below).

### Gestures blocked during an operation (S-50)

- **Gestures blocked during an operation** (S-50): as long as a merge, a rebase, a cherry-pick or a revert is in progress (launched in Octogit or in the terminal, read by `read_operation`), or a Pop or an Apply is in conflict (state held by `src/App.svelte`):
  - `History` disables the branch selector and Branch of `Toolbar`, Stash and Pop of `StashButtons`, `SyncButton` (Fetch All and Pull) and `PushButton` (button, "Force push" included);
  - a double-click on a branch checks nothing out;
  - in `RefContextMenu`, Checkout, "Create branch here", Rename, "Delete local", "Delete from origin", Pop of a stash, merge, rebase and Soft, Mixed, Hard of "Reset `<current>` to here ›" are disabled with the reason "Operation in progress." (tooltip for merge and rebase since S-84), Cherry-pick, Revert and "Interactive rebase from here" are disabled without a displayed reason;
  - `CommitDetail` disables Checkout and "Create branch here" (reason in the tooltip) as well as Cherry-pick and Revert (no reason).
- Open inline inputs (Branch, Rename) close as soon as the operation is detected. No shortcut launches these gestures; they become active again at the end of the operation (Continue, Abort, Done, or finished in the terminal, detected on return to the window).
- The core also refuses each of these gestures with "Operation in progress.", before any Git subprocess, changing nothing (`ensure_no_operation` of `src-tauri/src/working_tree.rs`: `checkout_repository`, `create_branch_repository`, `rename_branch_repository`, `delete_branch_repository`, `delete_remote_branch_repository`, `stash_changes`, `pop_stash`, `merge_checked`, `rebase_checked`, `start_rebase`, `cherry_pick_checked`, `revert_checked`, `reset_branch`, `reset_hard`, `fetch_all_repository`, `pull_repository`, `push_repository`, `force_push_repository`); Continue, Abort, Done, `commit`, reads and the automatic fetch are not guarded.
- Identity: on a non-conforming repository or "No profile", the merge, rebase, cherry-pick, revert and "Interactive rebase from here" entries of `RefContextMenu`, the Cherry-pick and Revert buttons of `CommitDetail`, Start rebase of `InteractiveRebase` and "Delete from origin" stay active, without identity dimming or tooltip (S-91).
  - Launching them, by click or keyboard, launches no checkout, no merge, no rebase, no cherry-pick, no revert (including an already up-to-date branch) and displays a single error `Toast` ("Identity does not match profile Work." or "No profile"), without "Details", until it is closed.
  - This refusal (`refuseIdentity` of `src/App.svelte`) takes precedence over any other refusal of the same gesture (uncommitted modifications, range with a merge, commit without changes).
  - Checkout, Branch and Reset (Soft, Mixed, Hard, without an identity `Toast`) remain available; "Push tag" keeps its reason ("No profile.").
  - `start_interactive_rebase` redoes the identity guard on the Rust side (`ensure_conform`, like `rebase_branch`).
- Tests: `src-tauri/tests/operation_guard.rs`, `src/lib/components/RefContextMenuOperation.test.ts`, `OperationBlocked.test.ts`, `CommitDetail.test.ts`, `src/lib/screens/History.test.ts`, `InteractiveRebase.test.ts`, `e2e/operation-guard.spec.ts` (`conflict-merge`, `conflict-pick`, terminal operations launched by `git` in the test). No new fixture.
- Block logic in `src/lib/conflictBlocks.ts`, files in `crates/git/src/conflict.rs` (commands `list_conflicts`, `read_conflict_file`, `resolve_conflict_file`; the interface keeps the list of files seen in conflict at opening, hence Resolved).

### Rebase, Pull (rebase), cherry-pick and revert in conflict (S-40)

- **Rebase, Pull (rebase), cherry-pick and revert in conflict, operations launched in the terminal** (S-40): a conflict is no longer a cancelled refusal but an operation left in progress (`rebase-merge/`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`); `rebase_branch`, `cherry_pick`, `revert` and `merge_branch` return an `OperationOutcomeView` outcome (`conflict` true) and `pull_repository` a `PullView`, then `ConflictResolver` opens.
  - Ours = the replayed base, Theirs = the replayed commit for a rebase; current branch and picked or reverted commit for a cherry-pick and a revert; each side labeled "name · sha7".
  - `OperationBanner` names the operation ("Rebase in progress · feature/profiles onto develop · 2 / 5 · 1 file left", "Cherry-pick in progress · a1b2c3d onto develop", "Revert in progress · a1b2c3d on develop").
- **Continue rebase / cherry-pick / revert** (`continue_operation`, `crates/git/src/operation.rs`, editor neutralized): the commit is created with the original message and author, committer and signature of the local `.git/config`.
  - A rebase that stops again on a conflict keeps `ConflictResolver` open on the new files and the banner goes to the next step ("3 / 5"); otherwise the rebase finishes and the banner disappears.
  - The identity guard ("Identity does not match profile …", "No profile") applies to all operations.
- **Abort rebase / cherry-pick / revert** (`abort_operation`) puts the branch, the index and the tree back as before (Pull (rebase): the commit from before the pull); confirmed when a file is resolved ("Abort rebase? 2 resolved files will be lost."), direct otherwise.
- **Operation launched in the terminal**: the merge, rebase, cherry-pick or revert in progress is read from `.git` (`read_operation`) on opening the repository, on return to the window and on the watching event (which is also sent when an operation starts or ends without changing the tree); `OperationBanner` displays it with Resolve, without opening `ConflictResolver`, and disappears when it is finished or aborted in the terminal.
- Fixtures: `fixtures/conflict-rebase.sh <folder>` (rebase of 5 commits of `feature/profiles` onto `develop`, conflicts at steps 2 and 3, commit 2 by another author) and `fixtures/conflict-pick.sh <folder>` (cherry-pick of "Profiles settings" and revert of "Develop edit one" in conflict on `develop`); tests `crates/git/tests/operation.rs`, `src-tauri/tests/integrate_guard.rs`, `e2e/conflict-resolver.spec.ts` (terminal operations launched by `git` in the test).

### Pop and Apply in conflict, non-mergeable files, external editor (S-41)

- **Pop and Apply in conflict, non-mergeable files, external editor** (S-41): a Pop or an Apply that returns conflicted files opens `ConflictResolver` over `History`, with `OperationBanner` ("Pop in progress · stash@{0} into main · 4 files left", Abort pop, **Done** in place of Continue; Done also in the header of `ConflictResolver`).
  - Git leaves no marker for these operations: the state (stash name, Pop or Apply) is held in memory by `src/App.svelte` only; after Octogit is closed or reloaded the banner has disappeared and the files stay "Conflict" in `WorkingChanges`. The stash always stays in `git stash list`.
  - **Done** is active only when no file is in Conflicted anymore (otherwise dimmed, tooltip "n files still conflicted.", including on a non-conforming repository; Abort, Done, Mark as resolved, Keep ours, Keep theirs and Delete failing: error `Toast` with "Details", no success `Toast`); it unstages everything (`git reset -q`, as after a Pop without conflict), without a commit or an identity check.
  - **Abort pop / apply** puts the files touched by the stash back to their previous state (tracked ones to `HEAD` in the index and tree, untracked ones created by the stash deleted); with a resolved file, the same confirmation ("Abort pop? 1 resolved file will be lost."), otherwise direct.
  - For a Pop or an Apply, Ours is the current tree (branch and SHA of `HEAD`) and Theirs is the stash.
- **Non-mergeable file**: binary, deleted on one side and modified on the other, or renamed; `ConflictPane` then has neither Result nor Mark as resolved, only its type ("binary file", "deleted on one side", "renamed") and choices on the whole file:
  - **Keep ours** and **Keep theirs** (`git checkout --ours|--theirs` then `git add`; a side that does not have the path, case of a rename, deletes the file);
  - **Delete** (`git rm`) only if a side deleted it;
  - the file moves to Resolved.
- **Open in external editor** (header of `ConflictResolver`) opens the file in macOS's default application for its type (Tauri `opener` plugin called by `crates/platform`: `open_in_default_app`, which refuses a path outside the repository or nonexistent); Octogit has no editor setting.
- On the window's return to Octogit (focus event), the list and the chosen file are re-read: a file resolved in the terminal (`git add`) moves to Resolved, and Result is replaced by the file on disk only if it changed (unsaved input is then lost).
- Core: `crates/git/src/conflict.rs` (`list_stash_conflicts`, `resolve_unmergeable`, `NonMergeable`) and `stash.rs` (`stash_conflict_done`, `stash_conflict_abort`); commands `list_stash_conflicts`, `resolve_stash_conflict_file`, `resolve_unmergeable`, `finish_stash_conflict`, `abort_stash_conflict`, `open_file_in_default_app`. In the test browser, `open_file_in_default_app` stores the path in `window.__octogitOpened`.
- Fixture `fixtures/conflict-stash.sh <folder>`: `stash@{0}` ("park the wip") that conflicts on Pop on `main`: `settings.txt` (2 blocks) and `notes.txt` in text conflict, `logo.bin` (binary) and `old.txt` (deleted on the stash side) non-mergeable, `readme.txt` taken without conflict, `scratch.txt` untracked; tests `crates/git/tests/conflict.rs`, `crates/git/tests/stash.rs`, `crates/platform/src/lib.rs`, `ConflictPane.test.ts`, `ConflictResolver.test.ts`, `OperationBanner.test.ts`, `e2e/conflict-resolver.spec.ts`.
- Fixture `fixtures/conflict-merge.sh <folder>`: `develop` and `feature/profiles` (current) diverged, `settings.txt` in conflict on 2 blocks, `notes.txt` on 1 block, `readme.txt` auto-merged.
- Fixture `fixtures/conflict-merge-long.sh <folder>` (S-105): `long.txt` of 150 lines in conflict on 3 one-line blocks (lines 40, 90 and 120), for the scroll position of `ConflictPane` (`e2e/conflict-resolver.spec.ts`, measurement of the first visible line of the three areas); tests `crates/git/tests/conflict.rs`, `src/lib/conflictBlocks.test.ts`, `src/lib/components/ConflictPane.test.ts`, `src/lib/screens/ConflictResolver.test.ts`, `src/lib/components/OperationBanner.test.ts`, `AbortMergeDialog.test.ts`, `WorkingChanges.test.ts`, `src-tauri/tests/integrate_guard.rs`, `e2e/conflict-resolver.spec.ts`.

### Interactive rebase (S-42, S-43, S-99)

- **Interactive rebase (composition)** (S-42): right-click (menu key or Shift+F10) on a commit of the current branch (ancestor or tip): `RefContextMenu` offers **Interactive rebase from here**, after "Reset `<current>` to here ›".
  - The entry stays displayed on every commit and is disabled when it cannot apply (dimmed, no added text; its reason is a `role="tooltip"` tooltip on hover and on keyboard focus, S-86): "No current branch." in detached HEAD (for any commit), "Root commit cannot be rebased." on the root commit (without a parent, read from the graph's segments), no reason displayed for a commit outside the current branch (the spec fixes none), and during an operation (S-50, no reason). Neither click nor Enter launches it.
  - A range that contains a merge commit (from the chosen commit to the tip, following the first parent) is refused when the entry is chosen: "Range contains a merge commit (`<sha7>`). Choose a later starting commit." as an error `Toast` without "Details", which stays until closed (S-86; the merge closest to the tip is named, detected in the single traversal of `read_rebase_plan`, field `merge` of `RebasePlanView`), `InteractiveRebase` does not open, nothing changes.
  - `start_interactive_rebase` also refuses on the Rust side, before the identity and any Git subprocess: detached HEAD ("No current branch."), range that starts at the root commit ("Root commit cannot be rebased."), range with a merge (`octogit_git::refuse_inapplicable_rebase`).
- It opens `InteractiveRebase` over `History` (which stays mounted underneath): title "Interactive rebase of `<branch>` onto `<sha7 of the base>`" (the base is the parent of the chosen commit), `RebaseTodoList` from the chosen commit to the tip, the oldest at the top, everything as pick with the author's initials and abbreviated SHA.
  - One row: action menu (pick, reword, squash, fixup, drop) or keys **p r s f d**; **↑ ↓** change the selected row, **Alt+↑ Alt+↓** or the row's ↑ ↓ buttons swap it with its neighbor (it stays selected).
  - **Dragging a row** with the mouse moves it to any place in the list; it is selected on drop. It is taken by its whole surface, except the ↑ ↓ buttons, the action menu and the message fields; a press that moves less than 4 px is a click and selects the row.
    - During the drag the row is dimmed and an insertion line (`--focus`) shows where it will go, held against the edge of the visible area when that place is beyond it; no line where a drop changes nothing (original place, outside the visible part of the list). The list and the preview change on drop only, and the screen's keys are ignored until then.
    - The row moves alone, with its action and message: squash and fixup rows that followed it stay and join the commit now above them, as with the arrows.
    - Esc cancels the drag and leaves the screen open. Near the top or bottom edge of the visible area, the list scrolls, even with a still pointer.
    - Pointer events in `RebaseTodoList.svelte`, `moveLine` in `src/lib/rebasePlan.ts`; no HTML5 drag-and-drop (see `docs/architecture.md`).
  - Reword: "New message" field pre-filled with the original message; squash: "Combined message" field (messages joined in list order, fixup does not add its own), editable; a squash or fixup row is indented under the commit it joins, a drop row has its summary struck through.
- **Action colors** (S-99): the text and outline of the action selector, and a 3 px bar at the row's left edge (against the lane band, which keeps `--lane-1`), take the action's color: pick `ink` (no bar), reword `link`, squash `rebase-squash`, fixup `rebase-squash` (bar at 50% opacity), drop `danger`.
  - Each commit of the "Before" column of the preview carries the same bar (`PreviewItem.action` of `preview`, `data-action` on the row, the selector and the commit), followed on action change, move and Reset; "After" has none.
  - The action stays readable without the color (label, indentation, struck-through summary).
- The preview ("Before · n commits", "After · m commits", the base last) follows each gesture. **Reset** returns actions, order and messages from opening; **Cancel**, Esc and **Back to graph** return to `History`. As long as Start rebase is not clicked, nothing is launched or written in the repository (no rebase in progress, `git log`, branches, index and tree unchanged).
- **Start rebase** (S-43) launches the composition without an editor or a todo file to edit.
  - It is disabled (`aria-disabled`, dimmed, no added text in the footer; its reason is a tooltip on hover and on keyboard focus, S-86) when a squash or a fixup is the first kept row ("A squash or fixup cannot be the first line.") or when the message of a reword or the combined message of a squash is empty ("A message is empty."); it becomes active again and the tooltip disappears as soon as the cause disappears.
  - If commits of the range are already on the tracked remote branch (`branch.<name>.upstream`), an alert says so: "2 commits already pushed to origin/feature/profiles: a force push will be needed." (exact k, "1 commit" in the singular; nothing without a pushed commit or a tracked branch; command `read_pushed_range`, read-only).
- During execution (background task, the interface stays usable), `OperationBanner` displays "Rebase in progress · … · i / n" re-read from `.git` (`read_operation`), Continue and Abort are disabled there and Resolve absent while the rebase runs, Continue and Abort active when it stops on a conflict.
  - A conflict leaves the rebase in progress and opens `ConflictResolver` (Continue and Abort of S-40 finish or cancel it).
  - Uncommitted modifications refuse Start rebase with "Commit or stash your changes before rebasing." as an error `Toast` without "Details", before launching Git, changing nothing; another Git refusal (e.g. a `pre-rebase` hook) is a one-line error `Toast` with "Details" (raw Git output), changing nothing; these `Toast`s stay until closed, no message line appears in the screen and Start rebase stays usable (S-86). No success `Toast`.
- Without a conflict, the screen displays, keeping this line (it is part of the screen, it is not a `Toast`), "✓ Rebase complete · n → m commits. Graph updated." (n original commits, m = commits actually produced, re-read from the rewritten branch by `read_range_length` after the end, not those of the "After" preview; the tests compare it with the preview).
  - The editable list and the "already pushed" alert disappear (only the preview remains), `History` shows the rewritten branch, and `PushButton` asks for a second click to force push if pushed commits were rewritten; no remote ref changed, nothing is pushed.
  - The result is that of the preview: same commits, same order, same messages (reword and squash: the composition's field, including if modified); each commit keeps its original author and date, a squash or a fixup keeps the author of the commit it joins, the committer is the identity of the local `.git/config` and the commits are signed if that profile signs. A commit that became empty during the rebase is kept empty.
- Core: `crates/git/src/interactive_rebase.rs` (`start_interactive_rebase`, `read_pushed_range`, `read_range_length`); Git is launched with a sequence editor that injects a generated todo file (pick, fixup, drop; messages set by `exec git commit --amend -F -`), never an editor; commands `start_interactive_rebase` and `read_pushed_range`; validation and construction of the composition in `src/lib/rebasePlan.ts` (`startBlocker`, `todoEntries`).
- Non-conforming repository or "No profile" (S-50, S-91): the "Interactive rebase from here" entry and Start rebase stay active; choosing the entry does not open `InteractiveRebase` and Start rebase (click or shortcut) does not launch the rebase: a single identity error `Toast`, without "Details", taking precedence over "Commit or stash your changes before rebasing." and over the range with a merge; `start_interactive_rebase` also refuses on the Rust side before any Git subprocess, nothing changes.
- Reading the range: `crates/git/src/rebase_plan.rs` (`read_rebase_plan`, first parent, `gix`), command `read_rebase_plan` (read on opening a commit's menu: its success says the commit is on the current branch; its failure leaves the entry disabled); composition logic in `src/lib/rebasePlan.ts`.
- Fixture `fixtures/rebase-interactive.sh <folder>`: `feature/cleanup` (current), 6 commits on top of "Add parser" (`main`), varied authors, multi-line messages; optional second argument:
  - `pushed` (`<folder>-origin.git` bare, the first 3 commits pushed, `feature/cleanup` tracks them);
  - `conflict` (two more commits, "Edit notes one" and "Edit notes two", which conflict if the second goes before the first);
  - `slow` (`post-commit` hook that waits 2 s on the first commit created: a rebase with a reword lasts long enough to observe the banner).
- Tests: `crates/git/tests/rebase_plan.rs`, `crates/git/tests/interactive_rebase.rs`, `src/lib/rebasePlan.test.ts`, `src/lib/screens/InteractiveRebase.test.ts`, `src/lib/components/RefContextMenuRebase.test.ts`, `e2e/interactive-rebase.spec.ts` (`rebase-interactive`), `src-tauri/tests/inapplicable_guard.rs` and `e2e/inapplicable.spec.ts` (`inapplicable`, see "Cherry-pick and revert").

## Tags

- **Tags** (S-46): right-click (menu key or Shift+F10) on a commit of the graph › **Create tag**, last entry of `RefContextMenu` (after Cherry-pick, Revert, "Reset `<current>` to here ›" and Interactive rebase).
  - An inline name input replaces the commit's `RefLabel`, with a second field "Tag message (optional)" below; it widens over the graph without changing the refs column (180 px by default, or the set width).
  - Enter (in either field) creates without a message a lightweight tag (`git tag <name> <commit>`), with a message an annotated tag (`git tag -a <name> -m <message> <commit>`, the tagger's identity comes from the local `.git/config`); the tag immediately appears as a tag `RefLabel` in the graph and in the Tags section of `BranchSidebar`. HEAD, the index, the working tree, the branches and the commits do not change.
  - Under the field, "Tag v1.1.0 already exists." (name already taken) or "Invalid tag name." (refused by `git check-ref-format refs/tags/<name>`): while the message is displayed, Enter has no effect and nothing is created; Esc cancels without creating anything and returns the focus to the commit.
- Right-click on a tag (graph or `BranchSidebar`): **Push tag** and **Delete tag**.
  - **Push tag**: `git push origin refs/tags/<name>`, explicit refspec, never a force; no effect if the tag is already on `origin`. A branch push (`PushButton`) never pushes a tag: only Push tag pushes one.
  - **Delete tag** first reads, on `origin`, whether the tag is there (`git ls-remote --tags --refs origin refs/tags/<name>`), then confirms ("Delete tag v1.2.0?", focus on Cancel, Esc) with "It will also be deleted from origin." if it was pushed, "It exists only in this repository." otherwise; Cancel and Esc change nothing.
  - Delete tag deletes on `origin` first (`git push origin --delete refs/tags/<name>`: never a branch of the same name), then locally (`git tag -d`); if the remote deletion fails, the local tag is kept.
  - If `origin` does not answer, the confirmation does not open: "Origin could not be reached." in one line, nothing is deleted.
- Push tag and the deletion of a pushed tag are refused with Push's reason ("Identity does not match profile Work." or "No profile.") when the identity is non-conforming: the Push tag entry is disabled with that reason and the `ensure_conform` guard also refuses on the Rust side before any subprocess; a tag that is only local is deleted without an identity check. The other failures: generic one-line message.
- Core: `crates/git/src/tag.rs` (`check_tag_name`, `create_tag`, `tag_on_origin`, `push_tag`, `delete_tag`), commands `check_tag_name`, `create_tag_repository`, `tag_on_origin`, `push_tag_repository`, `delete_tag_repository`; same guards as branch creation (one gesture at a time, never during a fetch of the same repository).
- Tests: `crates/git/tests/tag.rs`, `src-tauri/tests/identity_block.rs`, `src/lib/components/RefContextMenuTag.test.ts`, `RefLabel.test.ts`, `BranchSidebar.test.ts`, `src/lib/screens/History.test.ts`, `e2e/tags.spec.ts` (`refs`, `push.sh`, no new fixture).

## History search

- Search in the history (`SearchBox`, to the right of line 2 of the `History` `Toolbar`, compact: a magnifier in front of a 170 px field; the counter, the Previous / Next match arrows and "Show matches only" stay displayed next to the field, so the whole box exceeds 170 px): Cmd+F gives the field focus (input selected).
  - The input is searched, case-insensitively, as a substring of the summary, the description (message body), the author's name and address and the SHA; stash rows and the WIP row are not results.
  - The results are highlighted in the graph (tinted background and bold summary, never color alone) in graph order, the first is selected and the counter says "position / total" ("No results" without a result, the selection then does not change).
  - Enter (or ↓) goes to the next result, Shift+Enter (or ↑) to the previous (starting from the selected commit if it is among the results, otherwise from the search's position), wrapping to the first after the last and vice versa; the graph scrolls to the chosen result, whose `CommitDetail` opens.
  - A full SHA, or an abbreviated one of at least 4 characters that designates only one, selects that commit without any other gesture.
  - "Show matches only" leaves in the graph only the result rows (the lanes stay those of the whole history); unchecked, all rows come back; without a result, it removes nothing.
  - Neither the input nor the checkbox is remembered.
- The summary, author and SHA are searched in the interface (`src/lib/search.ts`); the description is searched only in the core: command `search_commit_messages` (`crates/git`, `search_messages`, same 10,000-commit range as the graph) launched after a 150 ms pause in typing.
- Repository for the search: `fixtures/search.sh <folder>` (120 linear commits; "notify" in three summaries and, alone, in the body of the fourth; a single author "Zoé Quillet"); `fixtures/large.sh` serves the test on 10,000 commits.
- Tests: `crates/git/src/lib.rs`, `src/lib/search.test.ts`, `src/lib/components/SearchBox.test.ts`, `src/lib/screens/History.test.ts`, `e2e/search.spec.ts`.

## Test fixtures

- Repository for `DiffView`: `fixtures/diff.sh <folder>` ("Rework notes and logo": an added file, a deleted one, a binary modified from 7 to 11 bytes, a modified text; 60 empty commits above to scroll the graph).
- Repository with all the refs: `fixtures/refs.sh <folder>` (tags, stash, `develop` 2 ahead and 3 behind a bare `origin`, remote-only branch, merge, signed commit).
  - `fixtures/sidebar.sh <folder>` adds to it the remotes `upstream` and `backup`, the branches `feat/api`, `feat/ui/x` (on `main`), `feat/graph` (on `develop`, more recent) and the tag `v0.9.0`, for `BranchSidebar`.
  - `fixtures/layout.sh <folder>` builds 23 local branches (the current one last), 3 branches on `origin` and no tag or stash, for the height of the sections.
  - `fixtures/wide.sh <folder>` builds 40 one-commit branches that start from the same commit (more than 40 lanes), for the graph width.
- Repository for fine-grained staging and Discard this file: `fixtures/stage.sh <folder>` (`lines.txt` of 20 lines modified in three unstaged blocks, `staged.txt` staged in two blocks, `both.txt` with one staged line and another unstaged, `logo.bin` binary modified, `lib/ProfileBadge.svelte` untracked).
  - Repository for Discard this file on the Staged group: `fixtures/discard.sh <folder>` (`git/command.rs` staged then modified again, `lib/Toast.svelte` added to the index, `src/a.ts` → `src/b.ts` staged, `gone.txt` deleted then staged, `keep.txt` modified unstaged, `lib/ProfileBadge.svelte` untracked); tests `crates/git/tests/discard.rs` and `e2e/discard.spec.ts`.
  - Repository for Discard all: `fixtures/discard-all.sh <folder>` (`git/command.rs` staged then modified again, `git/other.rs` staged, `keep.txt` modified unstaged, `lib/ProfileBadge.svelte` untracked, `build.log` ignored by `.gitignore`: "2 staged, 1 unstaged and 1 untracked files"); tests `crates/git/tests/discard_all.rs` and `e2e/discard-all.spec.ts`.
- Repository with 3 modified files: `fixtures/wip.sh <folder>` (3 commits on `main`, `file.txt` modified and `notes.txt` untracked, both unstaged, `keep.txt` modified and staged), for the WIP row and `WorkingChanges`.
  - Three-lane repository for the WIP's lane: `fixtures/wip-lanes.sh <folder>` (branches `main`, `a` and `b` from the first commit, no merge; HEAD on `a`, `file.txt` modified: the WIP is on `a`'s lane, the second, and no lane moves).
  - Repository where a branch occupies the current branch's lane: `fixtures/wip-lane-taken.sh <folder>` (`main`, `b`, the orphan branch `c` then `a` at HEAD, `file.txt` modified: with the WIP, `c` goes from the third to the fourth lane, to the right of all the others, which the graph width test also serves).
  - Repository where a branch descends from the current branch's last commit, above it: `fixtures/wip-lane-above.sh <folder>` (`main`, `a` at HEAD, `x` child of `a`, `file.txt` modified: with the WIP, `a` keeps its lane, which carries only the WIP line above it, and `x` goes to the next lane).
- Repositories of `PushButton`: `fixtures/push.sh <folder> [scenario]` starts from `refs.sh` then, depending on the scenario:
  - `ahead` (default: `develop` 2 ahead and up to date with the remote);
  - `published` (nothing ahead);
  - `unpublished` (current branch `local-only` without tracking);
  - `diverged` (`develop` 2 ahead and 3 behind: another clone pushed to `origin`);
  - `no-origin` (branch without tracking, no remote);
  - `empty-origin` (like `unpublished`, but `origin` is an empty bare: no `origin/…` ref in the repository).
- Repository of 10,000 commits: `fixtures/large.sh <folder>` creates it in under a second (a single `git fast-import`, deterministic). It serves the performance test of `e2e/graph.spec.ts` (opening in under 3 s, scrolling from the first to the last commit without a gap, at least 50 frames/s on Chromium); this test, about fifteen seconds long, runs with the others through `pnpm e2e`. For it alone: `pnpm e2e -g CA-23`.
