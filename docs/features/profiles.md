# Profiles

## `ProfileSettings`

- **Cmd+,** opens `ProfileSettings` from `History` or `Welcome`; Escape returns to the originating screen.
  - From `History`, the screen opens on the repository's active profile (the first in the list if it has none).
  - `Welcome` also has a **Profiles** button (Cmd+,), and the badge menu has **Edit profiles…**.
- With no profile, only "Create a first profile" is shown (Name, `user.name`, `user.email`, SSH key chosen or generated, see below; `user.name` empty by default, nothing taken from `~/.gitconfig`).
- Afterwards: the profile list (color dot, name, `user.email`), **New profile**, and for the selected profile its name, color (one of the 6 lane colors), `user.name`, `user.email`, commit signing and key path, saved by **Save** (disabled if `user.name` or `user.email` is empty).
- **Alt+↑ / Alt+↓** move the selected profile up or down; the order is remembered.
- Escape with unsaved changes opens "Discard changes to profile … ?": Save (saves then closes), Discard (closes without saving), Cancel (stays with the changes).
  - As long as Name, `user.name`, `user.email` or the SSH key is missing, Save is disabled and dimmed (`aria-disabled`, focusable) with the same tooltip as the form's Save; a click does not save it and closes nothing.
- **Create profile** and **Save** (form) are disabled and dimmed as long as Name, `user.name`, `user.email` or the SSH key is missing, including for an existing profile without a key.
  - No text is added in the form: a tooltip (`role="tooltip"`, hover and keyboard focus) lists only the missing fields ("user.email is required.", "Name, user.name and user.email are required."; function `requiredReason` of `src/lib/missingFields.ts`).
  - Neither a click nor Enter creates or saves.
- The errors of this flow (key generation, profile writing, clipboard copy, deletion) are one-line error `Toast`s, closed only by their own button, with "Details" only when the error comes from Git; no success `Toast`. The result of Test connection, the "existing file" message of Generate ed25519… and the list of repositories not updated stay in the screen.

## Profile SSH key

- **Choose…** opens the file picker in `~/.ssh` and shows the path and the `SHA256:` fingerprint of the key (the one from `ssh-keygen -lf`).
- **Generate ed25519…** creates `~/.ssh/id_ed25519_<profile name>` (mode 600) and its `.pub`, with an optional passphrase, and refuses, naming the file, to overwrite an existing file.
- **Copy public key** puts the public key (a line `ssh-ed25519 AAAA…`) in the clipboard, "to paste in GitHub › Settings › SSH keys".
- An existing key protected by a passphrase and without a `.pub` asks for its passphrase once: the `.pub` is written next to the private key.
- The profile stores the key path, never its content; keys are never deleted by Octogit.
- Everything goes through the system's OpenSSH `ssh-keygen` (see Prerequisites in [local-setup.md](../local-setup.md)).

## Passphrases

- Kept in the system keychain (macOS: Keychain; Windows: Credential Manager; Linux: Secret Service; service "Octogit SSH passphrase", one item per key path), never in a JSON file, never logged nor sent back to the interface, and never asked again.
- Manual test of the real keychain on each system (not covered by the automated tests): generate a key with a passphrase in `pnpm tauri dev`, check the item in the system keychain (Keychain Access, Credential Manager, Passwords and Keys), relaunch.
- The home folder is `HOME` (`USERPROFILE` on Windows) and `~/.ssh` its `.ssh` folder.

## Test connection

- **Test connection** (next to Copy public key) always runs the system's OpenSSH `ssh` (macOS `/usr/bin/ssh`, Windows `System32\OpenSSH`, never looked up in the `PATH`; Linux, the one in the `PATH`): `ssh -T -F none git@github.com -i <profile key> -o IdentitiesOnly=yes -o IdentityAgent=none`. Only the profile key is presented, whatever the content of the SSH agent and of `~/.ssh/config` (`-F none`).
- Answer "Hi `<account>`! You've successfully authenticated…" (even if `ssh` exits with code 1): "✓ github.com: authenticated as @`<account>`".
- Refusal: "Test failed:" followed by the raw SSH message (in mono) and "Public key not added on GitHub yet?", with Copy public key and **Test again**.
- The button keeps focus during the test (`aria-disabled`).
- No answer: interrupted 10 s after the click, "No response from github.com after 10 s.", same buttons.
- Nothing is ever asked in the background: closed input, `BatchMode` without passphrase.
  - The keychain passphrase goes through `SSH_ASKPASS`, which reads a named pipe read only once (macOS and Linux: FIFO with mode 600 in a 700 folder; Windows: `\\.\pipe\…` pipe reserved to the current user, `windows-sys` crate), never the environment nor the command line.
  - An unknown host key is accepted on first contact (`StrictHostKeyChecking=accept-new`).

### Connection test under test

- The test bridge launches `fixtures/fake-ssh/ssh` by its path (never a real call to GitHub; the shipped application reads no path from the environment).
- It logs the received options in `<SSH folder>/fake-ssh.log` (`FAKE_SSH_LOG`) and answers according to `FAKE_SSH_MODE`:
  - `ok` ("Hi $FAKE_SSH_ACCOUNT!", default `octogit`);
  - `denied` (refusal);
  - `silent` (silence beyond 10 s);
  - `serve` (clone: serves `git upload-pack` on the `--bare` repository `$FAKE_SSH_SERVE_ROOT/<requested path>`, so `git@github.com:org/app.git` on `<root>/org/app.git`; `FAKE_SSH_ALLOWED_KEY` accepts only that key, presented with `-o IdentitiesOnly=yes -o IdentityAgent=none`, otherwise "Permission denied"; `FAKE_SSH_DELAY` delays the answer in seconds: slow clone).
- In `pnpm dev:web`, set by the address: `?fake_ssh_mode=`, `?fake_ssh_account=`, `?fake_ssh_serve_root=`, `?fake_ssh_allowed_key=`, `?fake_ssh_delay=`, `?ssh_test_timeout_ms=` (test timeout, 10 s by default; the silence e2e tests bring it down to 1 s).
- Since the bridge launches one process per command, the clone writes its progress there in `clone.progress` and watches `clone.cancel` (set by the command `cancel_clone`) in the data folder; the test interface re-reads `get_clone_progress` every 100 ms to emit the `clone-progress` event.
- Rust tests: `test_connection_with` receives the fake `ssh`, the deadline and its variables.
- Tests and screenshots: the SSH folder is set by `OCTOGIT_SSH_DIR` (see `.env.example`); in `pnpm dev:web`, `?ssh_dir=<path>` in the address.
  - With neither, the test bridge never writes in the real `~/.ssh`: it uses `ssh/` under the data folder (`.dev-data/ssh/`, ignored by Git).
  - Paths under `/Users/<name>` are displayed with `~` (display only).
  - The test bridge keeps passphrases in a fake file keychain `<data folder>.keychain-fake.json` (pattern `*.keychain-fake.json` ignored by Git), which exists only in the bridge: the shipped application always uses the system keychain.

## Storage

- Profiles live in `profiles.json` (`version` 3, field `profiles` in list order, each with its `rules` and `delete_worktree_branch`, the last state of "Also delete branch": see [Worktrees](worktrees.md#deleting-a-worktree)) under `OCTOGIT_DATA_DIR`, written atomically.
- A version 1 file (without rules) is read with empty rules, a version 1 or 2 file with `delete_worktree_branch` true. It goes to version 3 at the next write (after a `profiles.v<n>.bak` copy).
- A version above 3 is refused (`DataTooNew`, `DataVersionError` screen, nothing is written: see [Data](../local-setup.md#data)).
- Octogit never reads nor writes `~/.gitconfig`.

## Matching rules

- **Matching rules** (`Matching rules`, under the form of a saved profile):
  - **Path rule** adds a path rule (`~/Dev/Pro/**`: `~` is the home folder, `*` a part of a name, `**` any depth; a path without a wildcard applies to the folder and everything it contains). On Windows, `\` separates folders like `/`, in the pattern (`C:\Work\**`, `~\Dev\**`) as in the repository path; on macOS and Linux, `\` is an ordinary character of a folder name. Matching is case-sensitive on every system.
  - **Remote owner rule** adds a rule `github.com/<owner>/*`, read from the `origin` remote only (SSH URL `git@github.com:owner/repo.git` or HTTPS `https://github.com/owner/repo.git`; another remote such as `upstream`, or the absence of `origin`, does not match).
- Each rule shows its type; the remove button deletes it.
- Rules are saved by **Save** (which stays disabled as long as a pattern is empty or the SSH key is missing).

## Attachment

- When a repository is opened (at launch or through `RepoPicker`), it is attached to the profile whose rule matches, provided that the rules of a single profile match (several rules of the same profile count as one).
  - `ProfileBadge`, in the `History` header and on each Recent row, shows its state.
  - With no matching rule, or if the rules of several profiles match, the repository stays "No profile": nothing is attached or written, even if its `.git/config` already contains `user.name`, `user.email` or `core.sshCommand`.
- The order of the profiles in `ProfileSettings` is only for display (list, badge menu): reordering changes no attachment.
- The remembered manual choice keeps priority.

## `ProfileBadge`

Three states.

- _Conforming_: name and color of the profile (the same dot as in the `ProfileSettings` list).
- _Non-conforming_: "⚠ Work · identity mismatch", distinct from the conforming state by the sign and the text, without relying on color.
  - This is the case of a local value that differs from the profile (see `IdentityMismatch`), and also of a profile with signing checked whose public key (`.pub`) is missing: nothing is then written in the repository, without a message.
  - It is also the case of a repository whose local `.git/config` contains at least one of the keys `user.name`, `user.email`, `core.sshCommand` without all four values being those of the profile, even if the difference is an absent value (for example `user.email` alone); the read-only reading of Recent gives the same state as opening.
  - Only a repository with none of these three keys is conforming before opening (opening writes its values).
- _"No profile"_: no profile attached (the text stays "No profile"; the menu lets you choose one).

## Badge menu

Click on `ProfileBadge` in the `History` header; Escape or a click elsewhere closes it. Entries, in order:

1. "Fix repository identity" at the top when the badge is non-conforming (same wording as in `WorkingChanges`).
2. "Fix commit identity" when at least one commit to push is offending (before the profile list, right after the previous one if present; absent otherwise).
3. The profiles in list order (the active profile checked).
4. **Edit profiles…** (opens `ProfileSettings` on the active profile).
5. **Reset to rules**.

- Choosing a profile attaches it by hand: the choice is remembered, and its values are written in the local `.git/config` only if none of `user.name`, `user.email`, `core.sshCommand` exists; otherwise `IdentityMismatch` is shown (nothing written, nothing completed) if a local setting differs or is missing; it is kept after relaunch, even if a rule designates another profile.
- **Reset to rules** clears the manual choice and attaches the repository by the rules (write or `IdentityMismatch` as on opening); it is disabled without a manual choice: the entry is dimmed, with the tooltip "No manual choice to reset." on hover and keyboard focus, with no click or shortcut.
- The menu has no message line: the refusal or failure of one of its actions (`.git/config` write, "Fix commit identity") is a one-line error `Toast`, with "Details" only if Git produced output; a success closes the menu without a `Toast`.

## What is written

In the repository's local `.git/config`, by `git config --local`, key by key, without touching the rest (remotes, branches):

- `user.name`, `user.email`;
- `core.sshCommand` = `ssh -F none -i <key> -o IdentitiesOnly=yes -o IdentityAgent=none` (only the profile key is presented; `-F none`: `~/.ssh/config` is not read, so its host aliases do not serve the attached repositories);
- the signing: checked, `commit.gpgsign=true`, `gpg.format=ssh`, `user.signingkey=<absolute path of the profile key's .pub file>`; unchecked, `commit.gpgsign=false` and neither of the other two keys. With a path, `ssh-keygen` uses the key from `ssh-agent` when it is loaded there, and otherwise reads the private key next to the `.pub`: a key without passphrase signs with no agent. The `.pub` must exist; without it, nothing is written.
- a `user.signingkey` holding the text of the profile's public key (the value earlier versions wrote) counts as the profile's value: it is replaced by the path, without a dialog, when the repository is opened, before a commit or a push, and on a profile Save.

Rules:

- Never in `~/.gitconfig`: every write uses `--local`.
- An already conforming `.git/config` is not rewritten (byte-for-byte identical).
- Without a dialog, these values are written only if none of `user.name`, `user.email`, `core.sshCommand` exists in the local `.git/config`.
- As soon as one of these keys exists and the four values are not all those of the profile (different value, or absent value such as `core.sshCommand` when only `user.email` is present), nothing is written or completed: `IdentityMismatch` is shown (see below).
- "No profile" writes nothing.

## `IdentityMismatch` (local `.git/config` differs from the profile)

Trigger: one of the four values `user.name`, `user.email`, `core.sshCommand`, signing, differs or is absent as soon as one of the first three keys exists. It triggers on opening, on choosing a profile in the badge menu and on "Reset to rules".

- `IdentityMismatch` ("Local Git config differs from profile Pro") shows:
  - the repository path;
  - the origin of the attachment ("matched by rule `<pattern>`" or "manual choice");
  - "Nothing has been written.";
  - a profile / local table of the four values (rows `user.email`, `user.name`, `core.sshCommand`, signing).
- Each difference carries the sign "≠" and the text "differs" (never color alone); an absent value is displayed "not set" and, when it causes the difference, also carries "≠ differs".
- As long as no choice is made, the `.git/config` stays byte-for-byte identical.
- **Overwrite with profile Pro** writes the profile values (same keys as above, keys targeted by `git config --local`; `commit.gpgsign=false` if signing is unchecked, `gpg.format` and `user.signingkey` removed) and closes the dialog.
- **Import local config into Octogit…** opens `ProfileSettings` on a new profile pre-filled with `user.name`, `user.email`, the key from `-i <key>` in `core.sshCommand` and the signing (checked if `commit.gpgsign=true`).
  - The name remains to be entered and the `.git/config` is not touched until Save is done.
  - **Save** creates the profile, attaches the repository to it, then writes its values in the `.git/config` like Overwrite (targeted keys, Octogit's form for `core.sshCommand`) and returns to `History`, conforming.
- **Cancel** or Escape closes the dialog without writing anything (Commit and Push stay blocked, see "Commit and Push blocked" below); it reappears at the next opening, including for a repository left as is after a profile Save.
- Under the table, it says "Until a choice is made, Commit and Push stay blocked.".
- An imported `core.sshCommand` of a different form (for example `ssh -i <key>`) is therefore put back in Octogit's form at Save: `IdentityMismatch` does not come back.

## Commit and Push blocked

- A repository whose identity is non-conforming (a local value differs, or the profile values cannot be computed, for example signing checked without a `.pub`) or "No profile" can neither create a commit (Commit, Cmd+Enter, Amend) nor push, with no workaround.
  - `PushButton` is disabled, without a counter, with the same reason as Commit in a tooltip ("Identity does not match profile Work.", or "No profile"), never "Force push".
  - Commit, Amend and Continue (in `OperationBanner` and `ConflictResolver`) are dimmed (`aria-disabled`) with the same short tooltip, without a message line; Continue gives the identity reason before "n files still conflicted.".
  - Cmd+Enter refused by identity (in `WorkingChanges` and `CommitDetail`) is an error `Toast` without "Details", the typed message stays.
  - The blocking that appears without a gesture (opening, return from the terminal, offending commit) emits no `Toast`.
- The guard is redone on the Rust side at the time of the action (`ensure_conform`, before any `git push`, publishing a "Not published" branch and Force push included), without trusting the interface: a refusal creates no commit, launches no `git push` and does not change the remote branch.
- No setting disables it.
- "Fix repository identity" (`WorkingChanges` or badge menu), Overwrite, or choosing a profile lift the blocking; Checkout, Branch, Reset… stay available.
- A push launched from the terminal escapes Octogit's control.

## Commits to push

- The commits of the current branch absent from every remote branch (`refs/remotes/<remote>/*`) of the target remote (that of the tracked branch, otherwise `origin`) are checked against the attached profile, at every read (command `get_push_check`, re-read on opening, after fetch, commit, push, pull, on `.git/config` change and on return to the window: a commit made in the terminal, even with `git -c user.email=… commit`, is seen on return).
- A commit is **offending** if its committer (name or address) differs from the profile, or if its author has the address of another of my profiles; addresses are compared case-insensitively.
  - An author who is none of my profiles (a colleague) does not make it offending.
  - Commits already present on a remote branch (for example a merged `origin/develop`) do not count.
  - A commit whose author and committer are both at fault is classified "committer".
- An offending commit blocks `PushButton`: "Push" disabled, with "1 of 2 commits authored as jag@perso.fr. Profile Work expects jag@work.fr." (or "… committed as `<name and address>`. Profile Work expects `<name and address of Work>`.", which takes precedence if both cases exist), in a tooltip only, without a commit list or message line.
- In the graph, the node of each offending commit carries a "✕" mark (accessible name "✕ author" or "✕ committer") and its row says the field in full words; the others have none.
- The guard is redone on the Rust side before any `git push` (`ensure_pushable`, after the repository identity one), with the same reason.
- No new fixture: the cases are built with `fixtures/push.sh` (scenario `published`) and `git`.

## Fix commit identity

- The "Fix commit identity" entry of the `ProfileBadge` menu (displayed as soon as a commit to push is offending, "Fixing…" during the rewrite) rewrites in a single gesture every offending commit to push, whatever its position (command `fix_commit_identity`, crate `git`, function `rewrite_identity`).
- Authorship of rewritten commits:
  - Each rewritten commit has Work (the attached profile) as committer, with the date of the rewrite.
  - Work is the author only if its author was another of my profiles (the original author date is kept).
  - A colleague (`alice@client.fr`, none of my profiles) stays author, with their name, address and date.
- The rewritten commits are signed according to Work (`commit.gpgsign`, `gpg.format`, `user.signingkey` of the local `.git/config`; `~/.gitconfig` plays no part).
- Messages and contents are unchanged; the topology is kept (a merge stays a merge).
- A non-offending commit to push above a rewritten commit is recreated on its new parent with its original author, committer, dates, message and content, signed according to Work; the others, and any commit already present on a remote branch, are never rewritten.
- The rewrite is done without checkout (`git commit-tree`, then a single update of the current branch by `git update-ref` with its expected old value): the working tree and the index do not change, and on failure the branch keeps its pointer. The old pointer stays in the reflog (no backup copy).
- Afterwards, the list is re-read, no commit is offending anymore, the graph marks disappear and "Push" is enabled: a normal push, never "Force push".
- The repository identity guard is redone on the Rust side (non-conforming or "No profile": refusal with the same reason, nothing is rewritten).
- With uncommitted changes (staged or not), the rewrite is refused with "Commit or stash your changes before fixing commit identity." as an error `Toast` without "Details" (it stays until dismissed), changing nothing.
- If signing fails, everything is refused ("The commits could not be signed. Nothing was changed.") and the branch stays unchanged.
- It goes through the same guard as the fetch and the push (never at the same time as a fetch of the same repository).
- Fixing by hand in the terminal is no longer necessary.
- No new fixture (cases built with `fixtures/push.sh`, scenario `published`, and `git`).

## Remembered manual attachment

- The repository attached by Import is recorded in `repositories.json` (`version` 6, field `manual_profiles`, key: repository path, value: profile identifier).
  - It takes priority over the rules and is kept on later openings.
  - If that profile is deleted, the repository is displayed "No profile" (it does not fall back to the rules).
- A version 2 to 4 file is read without a manual attachment and goes to version 6 at the next write.
- This storage also serves the badge menu (choosing a profile, "Reset to rules" which clears the entry) and the clone (the chosen profile is remembered here before opening).

## Editing a profile

- **Save** rewrites, with no other gesture, the local `.git/config` (`user.name`, `user.email`, `core.sshCommand`, signing, keys targeted by `git config --local`, other sections intact) of the recent repositories attached to that profile whose four values are all those of the old version.
  - A repository where a local setting differs, or is missing while another of the three keys (`user.name`, `user.email`, `core.sshCommand`) is present, stays byte-for-byte identical; Save lists it ("1 repository not updated: local settings changed by hand.", then the path of each) and `IdentityMismatch` is shown at its next opening.
  - An attached repository with none of these three keys is not targeted: it is neither rewritten nor listed, and receives the profile at its next opening.
  - A repository whose rewrite fails (signing checked without a `.pub` key, `git config` in error) is no longer listed in the screen: an error `Toast` "Could not update `<path>`: `<message>`" names it, with "Details" (raw system or Git output); the profile stays saved and the other repositories are rewritten.
- Contract: `save_profile` returns `failed` as `{ path, message }` (`FailedRepositoryView`, `src/lib/bindings.ts` regenerated).
- A repository that is no longer on disk is ignored.
- Changing only the name, the color or the rules rewrites nothing.

## Deleting a profile

- **Delete profile**: a confirmation ("Delete profile Work?") lists the attached recent repositories; Cancel changes nothing.
- After confirmation, the profile disappears from `profiles.json`, no `.git/config` is touched (nor SSH key, nor file) and those repositories are displayed "No profile".
