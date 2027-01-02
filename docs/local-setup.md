# Local setup

## Prerequisites

- macOS 13 or later, Apple silicon or Intel; Windows 10 22H2 or later, x64; Ubuntu 22.04 or later, x64
- The OpenSSH client, used for profile keys:
  - macOS: `/usr/bin/ssh` and `ssh-keygen` (provided by the system).
  - Windows: Microsoft's OpenSSH client (`C:\Windows\System32\OpenSSH\ssh.exe`, an optional Windows feature; the `ssh` from Git for Windows is never used).
  - Ubuntu: the `openssh-client` package (`ssh` and `ssh-keygen` from the `PATH`).
  - Client missing: a readable error on the first use of a key; nothing is checked at launch.
- Rust, version pinned by `rust-toolchain.toml` (installed by `rustup`)
- To build (`pnpm tauri dev`, `pnpm tauri build`): the Tauri 2 system prerequisites (https://v2.tauri.app/start/prerequisites/).
  - Ubuntu: `libwebkit2gtk-4.1-dev`, `build-essential`, `curl`, `wget`, `file`, `libxdo-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, plus `libdbus-1-dev` and `pkg-config` (Tauri links the libdbus library).
  - Windows: the Visual Studio C++ build tools (MSVC and Windows SDK) and WebView2 (already present on Windows 10 22H2 and 11, otherwise Microsoft's Evergreen Runtime).
  - macOS: the Xcode Command Line Tools.
- Node 26.13.0 (pinned by `.nvmrc`: `nvm install`) and pnpm 12.18.0 (`npm i -g pnpm@12`; corepack does not run pnpm 12)
- The `git` binary (macOS: Xcode Command Line Tools, Xcode or Homebrew; Windows x64: Git for Windows; Linux x64: the distribution's `git` package). A missing Git is detected at every launch on all three systems (`git --version`, without running Apple's stub `git`, which would open its own window):
  - `Welcome` shows "Git not found" and a single button specific to the system:
    - macOS: **Install Command Line Tools** (opens Apple's installation, `xcode-select --install`, can be run again after a cancellation).
    - Windows: **Download Git for Windows** (opens `https://git-scm.com/download/win` in the default browser).
    - Linux: **Open Git for Linux instructions** (opens `https://git-scm.com/download/linux`, which lists the command for each distribution).
  - Then the waiting state ("Waiting for the Command Line Tools installation…" on macOS, "Waiting for the Git installation…" elsewhere) with **Check again**.
  - Octogit rechecks on its own every 2 s and resumes the normal launch at most 5 s after Git responds, without a restart. On Windows, `platform` rereads the machine and user `PATH` from the registry with `reg query` at every recheck, because an already running process does not see the `PATH` updated by the installer.
  - Octogit does not download, install or modify Git: it only opens that page.
- `cargo-audit` for `pnpm audit:deps` (`cargo install cargo-audit`)

## Installation

```sh
pnpm install
```

## Running

- `pnpm tauri dev`: the application in its window; regenerates `src/lib/bindings.ts`.
- `pnpm dev:web`: the interface alone on `http://localhost:1420` (or `OCTOGIT_PORT` from `.env.local`) in the browser, with a local bridge that runs the real Rust commands (used by Playwright and the review screenshots).
- "About Octogit" (macOS: Octogit menu; Windows and Linux: Help menu) shows the installed version (`0.0.0` for a local build without a tag). There is no native menu in `pnpm dev:web`: the tests open the dialog with `window.__octogitOpenAbout()`, using the version from `?app_version=`.

## Quality commands

| Command             | Role                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `pnpm lint:rs`      | `cargo clippy` (warnings as errors)                                     |
| `pnpm lint`         | ESLint                                                                  |
| `pnpm format:check` | `cargo fmt --check` then Prettier (`pnpm format` writes)                |
| `pnpm test`         | `cargo test --workspace` then Vitest                                    |
| `pnpm e2e`          | Playwright on the interface served by `pnpm dev:web`                    |
| `pnpm audit:deps`   | `cargo audit` and `pnpm audit`                                          |
| `pnpm gen:bindings` | generates `src/lib/bindings.ts` from the Rust contract (`tauri-specta`) |
| `pnpm tauri build`  | application build (also runs `pnpm check`)                              |

## Data

Octogit writes its JSON files to `OCTOGIT_DATA_DIR`.

- **Default location.** In development and in tests, the default is the repo's `.dev-data/` folder (ignored by Git), never the folder of the shipped application, which is reserved for it:
  - macOS: `~/Library/Application Support/Octogit/`
  - Windows: `%APPDATA%\Octogit\`
  - Linux: `$XDG_DATA_HOME/Octogit/` or `~/.local/share/Octogit/`
  - This is the `Data` folder of Tauri's path API, resolved at startup by `init_data_dir`. The folder name stays `Octogit`, so existing macOS data is found without migration. `OCTOGIT_DATA_DIR` takes precedence over all three.
- **Environment variables.** `OCTOGIT_DATA_DIR` and `OCTOGIT_PORT` are read from `.env.local` at the root (not versioned, ignored by Git; copy `.env.example`), with no command prefix: `pnpm dev:web` and `pnpm e2e` load it through Node (`--env-file-if-exists`). A variable already set in the shell takes precedence.
- **How to launch.** Always launch through these pnpm scripts, never `npx playwright` or `cargo run` directly (they do not read `.env.local`).
- **Ports and test data.**
  - Under `pnpm e2e`, the port follows `OCTOGIT_PORT` but the test data stays in a temporary folder.
  - An absolute value is preferable for `OCTOGIT_DATA_DIR`.
  - `OCTOGIT_PORT` only affects `pnpm dev:web`: `pnpm tauri dev` always serves on port 1420, so two parallel `pnpm tauri dev` block each other.
- See `.env.example`.

Each file (`repositories.json`, `preferences.json`, `profiles.json`, `palettes.json`) carries a `version` field, which only changes if its format changes. Migrations go forward only:

- **Newer format**: a file whose `version` exceeds the one the installed version knows is refused (`DataTooNew` in `crates/store`). Octogit shows only the `DataVersionError` screen ("Data written by a newer version.", installed version, data format and format read, `Open release page`, Quit), opens neither `Welcome` nor `History`, and writes nothing: the files stay identical byte for byte. Any write to such a file is refused too.
- **Copy before migration**: before writing a file whose `version` `n` is lower than the current one, `store` copies it to `<name>.v<n>.bak` in the same folder (for example `profiles.v1.bak`), then keeps only the 4 copies with the highest `n` per file. A copy already present is replaced by the state about to be migrated. If the copy fails, nothing is written. A file already at the current version is not copied.
- **Going back to an older build**: Octogit never restores a copy on its own. To go back to an older build whose format is earlier, manually replace the file with the wanted `.bak` copy (renamed `<name>.json`) before launching that build.
- **Same format**: reinstalling an older version keeps the profiles, rules, recent repositories, preferences and the SSH passphrase (it is in the system keychain, service `Octogit SSH passphrase`, outside the files) as long as the data format has not changed.

## Repository layout

- `crates/git` (`octogit-git`): reading repositories with `gix`
- `crates/identity` (`octogit-identity`): identity profiles (`Profile` type, order); SSH keys (`ssh` module: generation, fingerprint, `.pub`, through `ssh-keygen`); assignment rules (`rules` module: Path, Remote owner, a single profile per repository); compliance and writing of the identity into the local `.git/config` (`local` module, through `git config --local`)
- `crates/store` (`octogit-store`): versioned JSON persistence, atomic writes
- `crates/platform` (`octogit-platform`): integrations specific to each system (macOS, Windows x64, Linux x64, chosen at compile time): data, keychain, OpenSSH, Git check, Tauri plugins
- `crates/update` (`octogit-update`, no Tauri): check for published versions (reads the release list of `jeanalexandre/octogit` through `reqwest` over HTTPS, comparison through `semver`)
- `src-tauri/` (crate `octogit-app`): Tauri commands and events, no logic
- `src/lib/screens/`, `src/lib/components/`: Svelte screens and components; `src/lib/styles/tokens.css`: color tokens; `src/lib/bindings.ts`: generated
- `.github/workflows/`: `prepare-release.yml`, opens the version pull request on demand, with auto-merge; `update-release.yml`, rebuilds that pull request when `main` moves (both use the `release` environment and its GitHub App, see [release.md](release.md#github-setup)); `release.yml`, builds and publishes the pre-release when `main` receives a version without a tag; `promotion.yml`, turns the tested pre-release into the stable release on a push to `production`; `conservation.yml`, purge of old installers on promotion to stable
- `scripts/`: `check-bundle.sh` (macOS), `release-prepare.mjs` (`pnpm release:prepare`: version, changelog and pull request), `pending-release.mjs` (version to publish), `release-to-promote.mjs` (pre-release to promote), `versions.mjs` (shared by them), `set-version.mjs` (writes the version), `changelog-section.mjs` (extracts the version's section from `CHANGELOG.md`), `release-notes.mjs` (release body), `conservation-releases.mjs` (assets to delete)
- `CHANGELOG.md`: changes per version, `## Unreleased` section at the top; each user-visible change adds its own there
- `assets/icons/`: supplied icons, source of `src-tauri/icons/` (`octogit.icns` copied as is to `icon.icns`, `octogit.ico` copied as is to `icon.ico`). To regenerate the PNGs: `pnpm tauri icon assets/icons/octogit-original-1024.png --output <temporary folder>`, keep only `32x32.png`, `128x128.png`, `128x128@2x.png` and `icon.png` in `src-tauri/icons/`
- `e2e/`: Playwright tests; `fixtures/`: scripts that build the sample repositories and the fake test `ssh`
- `docs/brief.md`, `docs/ux.md`, `docs/stack.md`, `docs/specs/`, `docs/ux/`, `docs/maquettes/`: product framing and specs; `docs/known-limits.md`: known limits and accepted risks
