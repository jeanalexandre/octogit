# Building and releasing Octogit

Octogit ships as four unsigned installers:

- `.dmg` for macOS on Apple silicon (`aarch64`) and another one for macOS on Intel (`x64`), both with an ad hoc signature, no Apple Developer account and no notarization;
- NSIS `.exe` for Windows x64;
- `.deb` for Ubuntu x64 (22.04 and newer).

There is no built-in updater: to update, download the new version.

For prerequisites and commands, see [local-setup.md](local-setup.md).

## Build

Each operating system builds its own format only (`pnpm tauri build` with no option builds the formats listed in `bundle.targets`, which is handy on macOS):

```sh
pnpm tauri build --bundles dmg    # macOS, for the processor of the Mac that builds
pnpm tauri build --bundles nsis   # Windows x64
pnpm tauri build --bundles deb    # Ubuntu x64
scripts/check-bundle.sh           # macOS only: mounts the .dmg (read-only) and checks Octogit.app: ad hoc signature, arm64, macOS 13 minimum, icon provided
```

On an Intel Mac, run `OCTOGIT_BUNDLE_ARCH=x86_64 scripts/check-bundle.sh`: it reads the `x64` `.dmg` and expects an x86_64 application.

With an argument, `scripts/check-bundle.sh <path>/Octogit.app` runs the same checks on that app folder without the `.dmg` or any mount. The tests in `src/livraison.test.ts` use it for the app content checks: `hdiutil` sometimes refuses to mount on the CI runner. Only one test mounts a real `.dmg`.

The installers are under `target/release/bundle/`:

- `dmg/Octogit_<version>_aarch64.dmg` (Apple silicon) or `dmg/Octogit_<version>_x64.dmg` (Intel)
- `nsis/Octogit_<version>_x64-setup.exe`
- `deb/Octogit_<version>_amd64.deb`

The macOS application is at `target/release/bundle/macos/Octogit.app`. A local build without a tag keeps version `0.0.0`.

## Install

- macOS: take the `.dmg` of your Mac ([which one?](../README.md#download)), open it, drag `Octogit.app` into `Applications`.
- Windows: run the `.exe`.
- Ubuntu: `sudo apt install ./<file>.deb`, or double-click it in the software manager.

Reinstalling an older version keeps your data (profiles, rules, recents, preferences, SSH passphrase) when its format has not changed; otherwise the app shows `DataVersionError` without touching anything (see [Data](local-setup.md#data)).

## First launch (downloaded version)

These installers are unsigned. Do this once:

- macOS (Gatekeeper blocks an app that is not notarized):
  - macOS 15 and newer (including macOS 26): System Settings › Privacy & Security › **Open Anyway** (after a first launch attempt). Right-click › Open no longer bypasses Gatekeeper;
  - macOS 13 and 14 only: right-click `Octogit.app` › **Open**, then confirm (the System Settings route works too);
- Windows: SmartScreen asks for confirmation: **More info**, then **Run anyway**;
- Ubuntu: no confirmation needed, installing through `apt` or the software manager is enough.

## Publishing a release

Releases are published on `jeanalexandre/octogit`. Two gestures are manual: starting the `prepare-release` workflow, then moving `production` forward. The version comes from `CHANGELOG.md`: there is no manual bump in `tauri.conf.json` or `Cargo.toml` (they are `0.0.0` in the repo; `package.json` is not concerned), and no tag to push.

1. Merge the open pull requests that belong in the version: one that is merged later may add its changelog entry to a section already published. Then, on GitHub, open Actions › **prepare-release** › **Run workflow**, on `main` ([`prepare-release.yml`](../.github/workflows/prepare-release.yml)). It computes the version from the commits since the last tag, moves the `## Unreleased` entries to `## X.Y.Z` and opens a pull request from the `release/next` branch, with auto-merge on.
   - A breaking change (`!` or `BREAKING CHANGE:`) gives a major version (a minor one while in 0.x), otherwise `feat` gives a minor one, otherwise `fix` a patch. With none of them, nothing is prepared.
   - The optional `version` field (`X.Y.Z`) forces the version.
   - If nothing can be prepared, or if a version pull request is already open, the run fails and its summary gives the reason. To change the version, close the open pull request first.
   - Entries of previous versions that have no stable release join the new section, because Octogit only shows the changelogs of stable versions.
2. GitHub merges the pull request once the `ci` check is green. If it is red, the pull request stays open and nothing is published: merge a fix into `main`. Each time `main` moves, [`update-release.yml`](../.github/workflows/update-release.yml) rebuilds the pull request from it: new "Unreleased" entries join the version, and its number is computed again unless you forced it. After the merge, [`release.yml`](../.github/workflows/release.yml) sees a version without a tag, builds the four installers, then creates the `vX.Y.Z` tag and the release in one go, **always as a pre-release**, with the version's changelog and the first-launch steps for each operating system. The Intel job also runs `pnpm test`, checks the `.dmg` and keeps the application open for 20 seconds, because the pull request CI does not run on Intel. If a build or one of these checks fails, neither the tag nor the release exists: re-run the workflow, or merge a fix.
3. Have colleagues run the [manual verification checklist](#manual-verification-checklist) below on the pre-release.
4. Once the verification passes, move `production` forward to `main`, fast-forward only (the "Release…" button of the factory). [`promotion.yml`](../.github/workflows/promotion.yml) turns the highest pre-release contained in `production` into the latest stable release, without rebuilding it, then purges the old installers. Commits of `main` newer than the tested tag wait for the next version, unless they contain another version already published as a pre-release: the highest one is promoted, tested or not. So do not prepare a version between the verification and this step. With no pre-release to promote, the workflow succeeds and says so.

If the verification fails, do not move `production`: fix, then prepare the next version.

### Preparing from your machine

`pnpm release:prepare [X.Y.Z]` does step 1 locally, with `gh` signed in to your account. Your branch and your uncommitted files are not touched. The pull request comes from `release/vX.Y.Z`, without auto-merge, and is not rebuilt when `main` moves: update and merge it yourself.

### GitHub setup

Done once, by the owner of the repository:

- a GitHub App used for nothing else, installed on this repository only, with **Contents** and **Pull requests** in read and write. `GITHUB_TOKEN` does not fit: its pull requests do not start the CI, and its merges do not start `release.yml`;
- an environment named `release`, limited to the `main` branch, with the variable `RELEASE_APP_CLIENT_ID` (client ID of the App) and the secret `RELEASE_APP_PRIVATE_KEY` (its private key, the whole `.pem` file);
- **Allow auto-merge**, in the repository settings.

Project rule: each pull request adds its user-visible changes under "Unreleased" in `CHANGELOG.md`.

## Release retention

The workflow [`.github/workflows/conservation.yml`](../.github/workflows/conservation.yml) runs on promotion to stable: `promotion.yml` calls it, because a promotion made by a workflow triggers no other one. A promotion made by hand on GitHub triggers it too (`release` event of type `released`, or `published` for a release published directly as stable). Runs are queued one after another, never in parallel. It keeps the installers of the promoted release and of the 3 previous ones (4 in total, stable versions ordered by version number) and deletes those of older stable releases.

- Only the installers (assets) are deleted: each release's page, changelog and tag remain.
- Pre-releases, drafts and withdrawn releases are neither counted nor touched.
- The purge only starts on promotion to stable: as long as the release stays a pre-release, nothing is deleted.
- The computation is done by `scripts/conservation-releases.mjs`. At the slightest doubt (empty list, promoted release not found among the stable ones) it deletes nothing and the job fails without undoing the release.

## Withdrawing a faulty release

On `jeanalexandre/octogit`: Releases › the release › **Delete**. The release disappears and Octogit ignores it.

- Keep the tag: without it, the next push to `main` could build and publish the version again.
- Do not tick "Set as a pre-release" instead: the next push to `production` could promote the version again.
- The withdrawn release is no longer counted: at the next promotion, an older stable release enters the 4 that are kept.
- A purge that has already happened is final: deleted installers do not come back.
- To go back to an older build that is still kept, install the installer from its release.

## Manual verification checklist

Checklist (CA-2 and CA-3 of `distribuer-et-mettre-a-jour`), on macOS (Apple silicon and Intel), Windows x64 and Ubuntu x64:

- [ ] the pre-release page, opened while not signed in to GitHub, offers exactly four installers (`aarch64` and `x64` `.dmg`, `.exe`, `.deb`), which `.dmg` to take, the changelog and the first-launch steps for the three operating systems;
- [ ] on a machine with neither Octogit nor build tools, install the installer taken from the release, following only those steps;
- [ ] Octogit launches and shows `Welcome` (macOS: CA-1 or CA-20 of `docs/specs/demarrer-un-depot.md`; Windows and Linux: CA-1 and CA-31 if Git is installed, CA-27 otherwise);
- [ ] the end-to-end journeys of the other specs pass, apart from per-system differences.
