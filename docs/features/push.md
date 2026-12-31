# Push

## `PushButton`

- `PushButton`, the second button of row 2 of the `Toolbar`, shows "Push", without a counter (the ahead count is in row 1, "↑n ↓m").
- A click pushes to that remote branch (explicit refspec, `push.default` plays no part): the indicator goes to 0 / 0; `HEAD`, the local branches and the working tree do not change; no tag is pushed.
- The push goes through the `git` binary (so the `core.sshCommand` of the local `.git/config`, never `~/.gitconfig`), under the same guard as the fetch (one network exchange at a time per repository).
- Meanwhile a wait indicator replaces the button icon (the label stays "Push") and the button does not restart.
- Success is a simple `Toast` `Pushed <branch> to <remote>.` (no more "Pushing…", no more message next to the button).
- With no commit ahead, the button is disabled, without a counter, with the reason "Nothing to push." in a tooltip (hover and keyboard focus).

## Branch with no tracked branch ("Not published")

- A current branch with no tracked branch shows "Not published" in row 1 of the `Toolbar` instead of "↑n ↓m", and `PushButton` stays enabled: a click creates it on `origin` under the same name and makes it track (`git push --set-upstream`, `branch.<name>.remote` and `.merge` written in the local `.git/config`).
- Its `RefLabel` goes from the ahead state (ring) to the synced state and "Not published" disappears.
- The button stays enabled even without an `origin` remote: the core decides at click time from `git remote get-url origin` (not from the `origin/…` refs, which are also absent from an empty `origin`).
- Without `origin` and with at least one other remote (S-55), the click opens the **remote list** (keyboard menu: arrows, Enter; Escape or Cancel closes it without pushing anything). Choosing a remote creates the branch there under the same name and makes it track (`git push --set-upstream <remote>`, never force; the remote must exist, otherwise "Unknown remote `<name>`." with nothing written), and "Not published" disappears.
- Commands: `list_push_remotes` (empty list with `origin`, or with no remote at all) and `push_repository_to`; `push_repository` does not change.
- The identity guard and the guard on the commits to push are redone before any `git push`, with the commits to push computed for the chosen remote (absent from every remote branch of that remote; `read_unpushed_to`, `ensure_pushable_to`): a non-conforming repository, "No profile" or an offending commit refuses (bare unchanged).
- With no remote at all, the click is refused and "No origin remote." is shown as a one-line message.
- Fixture: `fixtures/push.sh <folder> other-remote` (no `origin`, remote `backup` = bare `<folder>-backup.git` that already has the history; `pushRepo("other-remote")` and `backupOf` of `e2e/helpers.ts`); `e2e/push-remote.spec.ts`.

## Refusals and failures

- If the remote received commits from another clone, the push is refused, the remote branch does not change, and an error `Toast` "origin has commits you do not have locally." stays displayed until dismissed ("Details" only if Git produced output).
- Octogit never forces here: a force push is only offered after a local rewrite of already pushed commits (see below).
- Push is blocked when the repository identity does not conform or is "No profile" (see [Profiles](profiles.md): blocking Commit and Push).
- A failure for lack of network (30 s timeout exceeded, host not found, connection refused…) is a one-line offline `Toast` with "Details" (raw Git output); another failure (`git` not found, key refused) is a one-line error `Toast` (with "Details" if Git produced output); neither changes anything.
- When blocked by identity (mismatch, "No profile", offending commit), `PushButton` is disabled, keeps its label "Push" and carries a `danger` dot (`data-danger-dot`, decorative, `aria-hidden`) on its top right corner; the reason is still given by the tooltip.
- The refusal or failure of "Fix commit identity" (`ProfileBadge` menu) is an error `Toast`.
- A branch push pushes no tag: to push a tag, see **Push tag** in "`History` graph" (Tags) in [history-graph.md](history-graph.md).
- Push is also blocked by **offending commits to push**: see [Profiles](profiles.md) ("Commits to push"). In that state, "Fix commit identity", at the top of the `ProfileBadge` menu, fixes them in one gesture, then Push becomes a normal push again (never Force push): see [Profiles](profiles.md) ("Fix commit identity").

## Git errors (S-53)

- When Git refuses or fails for a reason other than those already named (checkout, Branch, Rename, local or `origin` deletion, Merge, Rebase, Cherry-pick, Revert, Fetch All, Pull, Push; commit, amend, Stash, Pop, Apply, Drop and Discard this file are error `Toast`s, S-82), the interface shows a one-line message "`<Action>` failed: `<first useful line from Git>`" (for example "Fetch failed: git@github.com: Permission denied (publickey).") and a "Details" link (`aria-expanded`) that expands the raw Git output, as is, in scrolling monospace (`ErrorDetails`, under the `History` message).
  - Fetch All, Pull and Push are error `Toast`s with the same "Details": `ErrorDetails` no longer serves `SyncButton` or `PushButton`.
- Contract: the commands return a string "one-line message, line break, raw output" (`octogit_git::failure_text`, `splitGitError` on the interface side); without a line break (named refusals, timeout, "Git could not run.") there is no "Details".
- After a refusal of Merge, Rebase, Cherry-pick or Revert that is not a conflict, no operation stays in progress: if Git leaves one without a conflicted file (an untracked file would be overwritten on replay), Octogit cancels it itself.
- Continue refused by Git (S-87), launched from `OperationBanner` or `ConflictResolver`: error `Toast` "Continue failed. Repository left as is. Resolve, then Continue again." with "Details" (raw Git output), still displayed until dismissed.
  - The operation stays in progress, `OperationBanner` stays, and no message line appears in the banner, the screen or `History`.
- The failures of Abort, Done, Mark as resolved, Keep ours, Keep theirs and Delete are also one-line error `Toast`s with "Details" (the file stays in Conflicted, Result keeps its content); their success shows no `Toast`.
- Out of scope: tags, stash, reset.
- A failing automatic fetch is an error `Toast` with the same "Details" (S-81).

## Force push

- When already pushed commits have been rewritten locally (Amend, rebase, reset, terminal included), `PushButton` keeps its label "Push" and its color at rest (marker `data-rewrite` on the group). A force push takes two clicks, without any dialog: the first one arms the button, the second one pushes.
- The rewrite is read by the command `get_force_push_check` (crate `git`, `read_rewrite`): the commits of the remote branch absent from the local branch that appeared in its reflog.
- There is no rewrite if the branch has no tracking, if it is not behind, or if an extra remote commit was never local (remote advanced by another clone, even combined with a rewrite): the push then stays refused, never forced, until that commit is integrated by a rebase pull.
- First click: nothing is pushed. The rewrite is read again, the SHA of the tracking ref is frozen as the lease, the button becomes "Force push" (`danger` fill, `on-label` text) and `ForcePushWarning` shows "2 commits on origin/feature/profiles will be overwritten." right under the `Toolbar`, over the top of the graph. The bar is an overlay (zero-height anchor, never `--banner-h`): nothing moves between the two clicks. The anchor is the `aria-live` region.
- Second click, or second keyboard activation: the force push starts. The wider button always covers its place at rest (it grows on both sides, or only to the left when the toolbar is short of room, as at 1280×720), so the mouse does not have to move. An activation less than 500 ms after the first one is ignored (double-click), and so are the repeats of a held Enter.
- Esc, a click or the focus outside the button, another branch, repository or screen, a change of the local or remote state of the branch, an identity block or an operation in progress cancel the confirmation, without a `Toast`. There is no timer. Esc closes nothing else (captured on the window: under WebKit a click does not focus the button). A press outside cancels at its release, so that the neighbour buttons, which move when the button shrinks, still get their click.
- A change of the branch or its remote branch made in a terminal is seen in under 1 s, and at the latest at the second click: `get_force_push_check` is read again, and if the branch, its head, its remote branch or the overwritten commits differ from the first click, nothing is pushed and the button goes back to rest.
- Force push runs `git push --force-with-lease=<remote branch>:<SHA of the tracking ref read at the first click>` (command `force_push_repository`): never a bare `--force`, and a fetch run in the meantime does not widen the lease.
- If the remote received a commit since that SHA, Git refuses, nothing is overwritten, and an error `Toast` says "Force push refused. origin/feature/profiles received a commit since the last fetch. Nothing was overwritten.", with "Details" (raw Git output). Any other failure is a `Toast` too: offline for a network outage, error otherwise, with "Details" if Git produced output. The button goes back to rest.
- While it runs, the bar is gone and the button keeps "Force push" with the wait indicator. On success, a simple `Toast` "Force pushed feature/profiles to origin." is displayed, the indicator goes to 0 / 0 and `PushButton` is disabled.
- Same guard as the fetch and the push.
- The identity guard and the guard on the commits to push (`ensure_pushable`) are redone on the Rust side at the head of `force_push_repository`, before any `git push`: a non-conforming repository, "No profile" or an offending commit refuses the force push (bare unchanged), even if the confirmation is already pending.
- `core.sshCommand` of the local `.git/config`.
- Fixture: `fixtures/force-push.sh <folder> [scenario]` starts from `push.sh ahead`, pushes the 2 local commits then rewrites them: `pushed` (default, no rewrite), `amend`, `squash`, `rebase` or `reset`; `<folder>-other` can then push a commit on `origin/develop` without the repository knowing.
