# Opening a repository

## Git not found

- **Git missing**: before opening the last repository, launch checks for Git.
  - Without Git, `Welcome` takes the "Git not found" state (text "Git is required. It is not installed on this Mac.", button **Install Command Line Tools**). This state has priority over the last repository and over the no-profile and repository-not-found states.
  - Recent, Open folder…, Clone… and Profiles are not shown there. Cmd+O, Cmd+Shift+C and Cmd+, (Ctrl+O, Ctrl+Shift+C and Ctrl+, on Windows and Linux) have no effect there (also in the waiting state).
  - No Apple window opens before the click.
  - On Windows and Linux (S-110):
    - The text is "Git is required. It is not installed on this system." and the button opens the Git page (`open_git_install_page`, `opener` plugin called from `platform`).
    - The waiting state stays displayed; a second click reopens the same page.
    - If opening is refused (no default browser), `Welcome` shows the raw system message, the address of the page and **Copy** (`copy_git_install_address`, which puts exactly that address on the clipboard). "Check again" and the automatic re-check stay active.
  - Commands: `install_command_line_tools` (macOS, crate `platform`) and `recheck_git` (same result as `get_launch_state`).
  - **Installation impossible** (S-55):
    - If the system refuses to open Apple's installation, `Welcome` shows the raw message it returned (`role="alert"`), the command `xcode-select --install` and a **Copy** button.
    - "Check again", "Install Command Line Tools" (which runs the command again on each click) and the automatic re-check (every 2 s) stay active. If Git is installed in the terminal with this command, launch resumes by itself, at the latest 5 s after `git --version` succeeds.
    - Copy calls `copy_install_command`, which puts exactly `xcode-select --install` on the clipboard (fixed text on the Rust side, never a text coming from the interface). In tests, `src/web-bridge.ts` stores it in `window.__octogitClipboard`.
  - In tests (`pnpm dev:web` and Playwright):
    - `?test_path=<folders separated by :>` replaces the bridge's `PATH`. A folder without `git` simulates Git missing, with a fake `xcode-select` (which refuses with a message and exit code 1 through `urlWithoutGit({ message })`). A `git` that appears there simulates the end of the installation (`urlWithoutGit` and `installFakeGit` of `e2e/helpers.ts`).
    - To simulate Windows or Linux under `pnpm dev:web`, add `?test_os=windows` or `?test_os=linux` (the interface and the bridge pick the texts and the page of that system).
    - `?fake_open_log=<file>`: the fake opener logs the address there instead of opening a browser.
    - `?fake_open_fail=<message>`: opening fails with this message.
    - See `urlWithoutGitOn` and `openedPages` of `e2e/helpers.ts`.

## From Welcome

- From `Welcome`: **Open folder…** (Cmd+O) opens the folder picker. The **Recent** list (name, path cut in its middle folders if needed, relative date of last opening, and the `ProfileBadge` of the attached profile or "No profile"), from most recent to oldest, opens a repository with one click.
  - The badge state of each recent entry is read without opening the repository and without writing anything (remembered manual profile, otherwise rules; reading of the local `.git/config`).
  - A recent entry whose folder has disappeared (or is no longer a Git repository) keeps its profile and does not display "identity mismatch": there is nothing to compare.

## Repository not found

- **Repository not found**: if the last opened repository was moved or deleted, at launch (`LaunchState::RepositoryNotFound`), or if the user clicks a recent entry that is missing or is no longer a Git repository (`OpenError::RepositoryNotFound`, also from `RepoPicker`), `Welcome` shows "Repository not found:" followed by the path (`role="alert"`), with **Locate…** and **Remove from recent**.
  - Locate… opens the folder picker (command `locate_repository`). The Recent entry (date kept), the manual attachment (`manual_profiles`) and the per-repository states (collapsed folders, graph width) move from the old path to the new one, without duplicates, then the repository opens in `History`.
  - A manual attachment to Perso stays Perso despite a path rule that designates Pro (rules are not reapplied).
  - A chosen folder that is not a Git repository is refused with `<dossier> is not a Git repository.`, the "not found" state is kept and nothing is written.
  - Remove from recent (command `remove_recent_repository`) only removes the Recent entry (the remembered manual attachment is kept): no file is deleted on disk, the entry does not come back on relaunch and `Welcome` returns to its normal state.
  - An existing folder that is not a repository and is not in Recent keeps its message `<dossier> is not a Git repository.`.
- A folder that is not a Git repository is refused with a message that names it; nothing is written in that folder.

## RepoPicker

- In `History`, the repository picker (`RepoPicker`, the repository name at the top left) lists the recent entries and also offers **Open folder…** and **Clone…** to switch repository in the same window.
  - **Profile selector**:
    - It is a `role="listbox"` list: the profiles in the order of `ProfileSettings`, then "No profile" and "All profiles". It filters the recent entries.
    - It opens on the profile of the displayed repository, and on "All profiles" when no repository is open (`Welcome` has it too, above Recent).
    - Choosing another profile (or "No profile") opens its last repository present on disk without confirmation (`switchProfile` of `App.svelte`, through `open_repository`: the repository moves to the top of Recent and opens at the next launch; a repository that is not found is skipped without a message and stays listed; if all are missing, the app returns to `Welcome`). Nothing is committed, stashed or cancelled.
    - "All profiles" and the profile of the displayed repository reopen nothing (graph selection and scroll kept): only the list is filtered, each row showing its `ProfileBadge` in "All profiles".
    - The filter is a state of `RepoPicker` alone: `ProfileBadge` neither reads nor writes it.
    - Keyboard: Tab reaches the chosen option, ↑ ↓ move the focus, Enter chooses.
  - **Profile without an openable repository** (no attached recent entry, or all not found) leads to `Welcome` (prop `emptyProfile`, state `emptyProfile` of `App.svelte`):
    - "No repositories for Perso", "Open a folder or clone one with this profile.", **Open folder…** and **Clone…**. Clone… opens `CloneDialog` with this profile already selected and editable (Clone… elsewhere, or ⌘⇧C: no profile selected).
    - For "No profile": "No repositories without a profile." and **Open folder…** alone, without Clone… (no clone without a profile).
  - **During a merge, rebase, cherry-pick or revert in progress** (including one started in the terminal, `operationBlocked`):
    - The profile selector and the recent list of `RepoPicker` are disabled and dimmed, with no text added in the menu.
    - The selector has its own tooltip "Operation in progress." (hover and keyboard focus). The list has a single tooltip for all its rows (hover on any row, focus of the list) and a single focus stop (`tabindex="0"` on the list, rows in `tabindex="-1"` and `aria-disabled`).
    - The rows can be traversed one by one again, without a tooltip, when the operation is finished (Open folder… and Clone… stay active); only the cut paths then have one.
    - `switchProfile` and `open` of `App.svelte` also refuse to open another repository; once the operation is finished or abandoned, they become active again.
  - Tests: `RepoPicker.test.ts`, `Welcome.test.ts`, `App.test.ts`, `e2e/switch-profile.spec.ts`, `e2e/operation-guard.spec.ts`.
  - See [profiles.md](profiles.md) for profiles and `ProfileSettings`.

## Cloning

- **Clone…** (Cmd+Shift+C, from `Welcome` or `RepoPicker`) opens `CloneDialog`: the profile first (list in the order of `ProfileSettings`, none selected), the SSH URL, then the folder.
  - **Fields**:
    - Once the profile is chosen, the dialog says ".git/config will get the Pro identity, SSH key and signing.".
    - The folder is pre-filled with the last parent folder of a successful clone (whatever its profile, including after a relaunch) plus the name deduced from the URL (`git@github.com:pro-company/client-git.git` gives `<parent>/client-git`). It is empty for the very first clone.
    - **Choose…** opens the folder picker and changes the parent folder.
  - **Disabled Clone**:
    - It is dimmed (`aria-disabled`, keyboard focus kept), with no text added.
    - On hover and focus, a tooltip (`role="tooltip"`) gives a single reason, the first that applies: "Choose a profile.", "Enter a URL.", "Choose a folder.", "The folder is not empty.", "HTTPS cloning is not supported.".
    - Without a reason, Clone is active and has no tooltip, and a successful clone shows no `Toast` (`History` is the visible result).
    - Esc or Cancel close the dialog without writing anything.
  - **How the clone runs**:
    - The clone (crate `git`, function `clone`, `git` binary as a subprocess, never asking for input) receives the profile's key through the `GIT_SSH_COMMAND` environment variable, never through `core.sshCommand`: the clone's `.git/config` keeps only what the attachment writes afterwards.
    - The profile is remembered as a manual attachment (priority over rules), then the repository is opened: the profile's identity, `core.sshCommand` and signing are written in the local `.git/config` before `History` is displayed, and the repository moves to the top of Recent (reopened at the next launch).
    - If writing the profile fails (`.pub` key missing for a checked signing), the cloned folder is kept, nothing is deleted, and `History` opens with a non-compliant badge; Commit and Push stay blocked.
  - **No profile**:
    - The dialog shows "No profile yet" and **Create profile…** (Clone stays dimmed, tooltip "Choose a profile.": no clone without a profile).
    - This button opens `ProfileSettings` on its creation form; after Save, `CloneDialog` comes back with the new profile selected and the URL and folder already entered (the state lives in `App.svelte`).
    - `Welcome` without a profile also offers **Create a first profile**, which opens this same form.
  - **HTTPS URL on github.com**:
    - A URL `https://github.com/org/app.git` (or `http://`, with or without `.git`) shows "Use git@github.com:org/app.git?", box checked by default.
    - Checked, the clone uses the SSH URL (`git remote get-url origin` returns `git@github.com:org/app.git`) with the profile's key only (`ssh -F none -i <clé> -o IdentitiesOnly=yes -o IdentityAgent=none`: the SSH agent is ignored).
    - Unchecked, Clone is disabled (tooltip "HTTPS cloning is not supported."), a click has no effect, nothing is cloned or written.
    - The entered URL stays displayed as typed.
  - **HTTPS URL on another host**: an `https://` URL of another host keeps its message under the URL ("Only github.com URLs can be cloned over HTTPS (converted to SSH).") and Clone is disabled with the same tooltip. The conversion is `github_ssh_url` of the crate `git` (repeated in TypeScript, `githubSshUrl`, for displaying the box).
  - **Progress**:
    - During the clone, the dialog says "Cloning client-git with profile Pro…" with a progress bar and "9 / 20 objects" (event `clone-progress`, read from the output of `git clone --progress`).
    - `git` is launched with `LC_ALL=C` so that this output is in English. Under 100 objects, `git` shows "Unpacking objects" instead of "Receiving objects"; both are read.
  - **Cancel**:
    - **Cancel** (command `cancel_clone`) stops `git clone` (SIGTERM, then SIGKILL after 2 s).
    - The destination folder returns to its previous state (absent if it did not exist, with the parent folders that `git` created; empty if it existed empty).
    - No Recent entry, last parent folder or attachment is written, and the input comes back without an error message.
    - Only one clone at a time.
  - **Non-empty destination folder**:
    - A destination folder that exists and is not empty is reported before any click: "The folder is not empty." followed by the path appears under the folder field (read-only check by the command `folder_not_empty`, function `destination_not_empty` of the crate `git`), and Clone is disabled with the same tooltip. An absent or empty folder clears the message.
    - The core keeps its refusal (`CloneError::DestinationNotEmpty`, before any launch of `git`, `<dossier> already exists and is not empty.`) as a safety net: content intact, nothing is written (no Recent entry, no last parent folder, no attachment).
  - **Other failures**:
    - Any other failure shows "Clone failed:" and the raw output of `git` (or SSH), with **Copy public key** (public key of the chosen profile) and **Try again** (retries with the same profile, URL and folder, without re-entering anything).
    - The dialog stays open with its fields, and the destination returns to its previous state (absent, parent folders created by `git` removed, or empty if it existed empty).
  - **Success, but memorization fails**: if the clone succeeds but remembering (attachment, last parent folder) fails, the cloned folder is kept and `History` opens without a message.

## Recent and persistence

- The opened repository moves to the top of Recent. At launch, Octogit reopens the last opened repository (`repositories.json`, version 6; versions 1 to 5 are migrated on read).
- The `last_clone_parent` field (version 6) remembers the parent folder of the last successful clone; when absent (before version 6), it leaves the folder empty.
- In tests (`pnpm dev:web`, Playwright), the native picker is replaced by the folder set in `window.__octogitChosenFolder`.
