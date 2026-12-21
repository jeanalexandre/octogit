# Automatic fetch

## Background fetch

- When a repository is opened (at launch or through `RepoPicker`), then every minute while it stays open, Octogit runs `git fetch --prune` in the background (using the machine's `git` binary: `.git/config` is respected, never written).
  - Only one fetch at a time per repository.
  - Switching repository stops the scheduling for the previous one.
  - A fetch that runs longer than 30 s is killed.
  - No input is ever requested.
- The fetch never modifies a local branch, `HEAD` or the working tree (no implicit pull): only the `origin/…` refs and the remote tags change. An `origin/…` deleted on `origin` disappears from the graph (prune); the local branch that tracked it stays untouched.

## `FetchStatus`

- `FetchStatus`, in the `History` header, shows "fetched n min ago": the age of the last successful fetch, updated without any action. A failure keeps the last age.
- When the automatic fetch (or Fetch All) fails for lack of network, `FetchStatus` shows "offline" alone (`role="status"`, readable without color). The automatic fetch retries every minute (a successful manual Fetch is enough too) and goes back to "fetched n min ago" at the first success, without any action.
- A failure that is not a network outage leaves "fetched n min ago": only the `Toast` reports it.

## Failure `Toast`s

- A failed automatic fetch emits a one-line `Toast` with "Details" (raw Git output), which stays until dismissed: an offline `Toast` for a network outage, an error `Toast` for any other reason (for example "Fetch failed: Permission denied (publickey).").
  - Only one automatic-fetch `Toast` appears as long as no fetch has succeeded.
  - When the cause of the failure changes during the series (network down, then key refused, or the reverse), it is replaced by a `Toast` with the type and text of the new failure.
  - Once dismissed, no other comes back (even if the cause changes).
  - A successful fetch, automatic or Fetch All, re-arms the emission; switching repository does too.
  - A successful automatic fetch emits nothing (`createFetchFailureGate` in `src/lib/fetchScheduler.ts`).
- A failing Fetch All, Pull and Push likewise emit an offline `Toast` (network down) or an error `Toast` (any other failure: key refused, or a refusal by Octogit such as a divergence or uncommitted changes), with "Details" when Git produced output. The type comes from the `kind` of the error returned by the command.
- A failure to read the repository (`refreshRepository`, commit detail or diff) keeps the graph from the last successful read and emits a one-line error `Toast` with "Details" (no "Details" for `notARepository` and `repositoryNotFound`, for which Git returns no output); there is no longer any error line in the right panel.

## `Toast` types

- A `Toast` has four types, passed by the caller, each with a 4 px bar on the left and a 16 px icon of the same color on a `surface-raised` background:
  - success (check mark, `success`);
  - neutral ("Already up to date.": "info" icon in `muted`, no bar);
  - refusal or error (cross in a circle, `danger`);
  - offline (network down, `warning`).
- A refusal, an error or an offline `Toast` stays until dismissed.
- The offline type is emitted by the automatic fetch, Fetch All, Pull and Push for lack of network.
- The icon carries the meaning without the color: two different types never share the same icon.

## What counts as a network outage

- In the `git` crate (`crates/git/src/failure.rs`, shared by fetch, pull, push, force push and tag push: `FetchError::is_offline`, `PullError::is_offline`, `PushError::is_offline`, `ForcePushError::is_offline`, `TagError::is_offline`), a network outage is a timeout or an output containing "Could not resolve hostname", "Could not resolve host", "Network is unreachable", "No route to host", "Connection timed out" or "Connection refused".
- An authentication refusal ("Permission denied (publickey)") is not one.

## Contract

- `fetch_repository`, `fetch_all_repository`, `pull_repository`, `push_repository`, `push_repository_to`, `force_push_repository` and `push_tag_repository` return an error `{ kind: "offline" | "failed", message }` (`FetchFailureView`), with the same message and the same raw output for "Details" in both `kind`s.
- Refusals by Octogit (identity guard, uncommitted changes, divergence, operation in progress) stay `failed`.
- A Pull while offline on a diverged branch is `offline` (the outage takes precedence over the divergence).
- Force push keeps its error in `ForcePushDialog` and Push tag keeps it next to the button (text of the `message`).
- No local branch, `HEAD`, working tree or `.git/config` changes, and the graph stays browsable.

## `Toolbar` of `History` (S-78)

- The `Toolbar` of `History` has two rows.
  - Row 1: `RepoPicker`, the branch selector, then on the right `FetchStatus`, the ahead / behind count ("↑2 ↓3", or "Not published" with no tracked branch), `ProfileBadge` and `ThemeSwitch`; the repository path is no longer displayed.
  - Row 2: five 32 px high action buttons (the height of `SearchBox`, row 2 is no taller), centered, in the order Fetch / Pull, Push, Branch, Stash, Pop (16 px icon with a 1.8 px stroke in front of a 12 px label on a single line, 10 px inner margin on each side, Halo glow around the button), and `SearchBox` on the right.
- A disabled button stays focusable (`aria-disabled`) and its reason is shown in a tooltip (`role="tooltip"`, on hover and keyboard focus), never inline and never in `title`.
- Shared component `ActionSquare.svelte`; `Toolbar.svelte` lays out the two rows, `History.svelte` supplies it with the components of each row.
- Tests: `Toolbar.test.ts`, `e2e/toolbar.spec.ts`.

## `SyncButton`

- `SyncButton`, the first button of row 2 of the `Toolbar`, shows "Fetch" (Fetch All) or "Pull" (either Pull, without distinguishing them) for the default action, with a separate chevron, to the right of the label, that opens the choice menu. A click outside the chevron runs the default action.
- A click runs Fetch All: `git fetch --all --prune` (all remotes, with prune), under the same guard as the automatic fetch (one fetch at a time per repository). The graph and `FetchStatus` (which restarts from "just now") update; no local branch, `HEAD` or working tree changes.
- During the action (Fetch All or Pull), a wait indicator (`loader-circle`, rotating, still under `prefers-reduced-motion`) replaces the button icon. The button keeps its label "Fetch" or "Pull", becomes `aria-busy` and `aria-disabled`, and does not restart.
- Sync results are shown in a `Toast` at the bottom left of the window (S-77 for Fetch All, S-80 for Pull, Push, publish and Force push; no message remains next to the button):
  - A success is a simple `Toast` ("Fetched all remotes.", "Pulled feature/profiles from origin.", "Already up to date.", "Pushed feature/graph to origin.", "Force pushed feature/profiles to origin."); it disappears by itself after 10 s unless hovered, focused or the window is inactive.
  - A refusal ("Branch has diverged…", "Commit or stash your changes before pulling.", "origin has commits you do not have locally.") or a Git failure (one line and "Details" with the raw output) is an error `Toast` that stays until dismissed.
  - Cancelling the remote list of `PushButton`, Cancel or Escape in `ForcePushDialog` emit no `Toast`.
- Components `Toast.svelte` and `ToastLayer.svelte` (mounted once in `src/App.svelte`, `aria-live` zones included), shared queue `src/lib/toasts.svelte.ts` (`emit`):
  - at most 5 visible `Toast`s, removing simple ones first, never an error;
  - identical results merged into "×n";
  - "Dismiss all" from 3 errors.
- Tests: `Toast.test.ts`, `e2e/toast.spec.ts`.

## Default action menu

- The arrow opens a single-choice menu (Escape or a click elsewhere closes it): Fetch All, Pull (fast-forward only), Pull (rebase). Checking an entry makes it the default action and changes the label, without running anything.
- The choice applies to all repositories and persists after Octogit is relaunched: `preferences.json` (field `sync_action`: `fetch_all`, `pull_ff_only` or `pull_rebase`; absent: Fetch All).

## Pull (fast-forward only)

- `git pull --ff-only` aligns the current branch on its tracked branch (the indicator goes to 0 / 0 if it had no local commit).
- A divergence is refused without changing anything, with an error `Toast` "Branch has diverged: 2 local, 3 on origin." (numbers and remote true at the time of the refusal; no "Details", refusal named by Octogit).
- Uncommitted changes also refuse the Pull ("Commit or stash your changes before pulling.").
- A successful Pull emits `Pulled <branch> from <remote>.`, or "Already up to date." when the branch had no lag before the launch (lag read in `screen.repository.refs`, no contract change).

## Pull (rebase)

- `git pull --rebase` replays the local commits on top of the tracked branch (linear history).
- On a conflict (S-40), the rebase stays in progress (no merge commit, `git status` shows it) and `ConflictResolver` opens (`pull_repository` returns `conflict` true); Abort rebase brings the branch back to its commit from before the pull. A conflict in Pull (rebase) emits no `Toast`: `ConflictResolver` takes over.
- Never a merge commit, whatever `pull.rebase` and `pull.ff` say in `.git/config`.

## Pull (both modes)

- A Pull goes through the same guard as the fetch (one network exchange at a time per repository), updates the graph, the working tree and `FetchStatus`, and the button shows its wait indicator meanwhile.
- A Pull that fails for lack of network emits an offline `Toast` with "Details" (raw Git output), nothing changes; a key refusal, a divergence or uncommitted changes stays an error `Toast`.
- On a "Not published" branch (no tracked branch), both Pulls are disabled with the reason "Branch not published." (tooltip and accessible text); their menu entries stay checkable and Fetch All stays enabled.

## SSH and concurrency

- Fetch and Fetch All read the `core.sshCommand` of the repository's local `.git/config` (the profile's SSH key); `~/.gitconfig` is neither read to choose the key nor written.
- `SyncButton` and `PushButton` never run two actions at once: while Fetch All, Pull, Push, publish, Force push or Fix commit identity is running, the other button runs none (the click is ignored in `App.svelte`, `networkActionRunning`) and does not show the wait indicator, which is reserved for the button that is working. The guard of `runFetchNow` (one network exchange per repository) stays underneath.

## Testing

- In test, the 60 s interval is set with `?fetch_interval_ms=<ms>` in the `pnpm dev:web` address (read by `src/web-bridge.ts`, no effect in the shipped application).
- A network outage is simulated with `?fake_ssh_mode=offline` (fake `ssh` of `fixtures/fake-ssh/ssh`: "ssh: Could not resolve hostname …", code 255) on an `origin` with an SSH URL; `e2e/offline.spec.ts`.
