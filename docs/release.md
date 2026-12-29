# Building and releasing Octogit

Octogit ships as three unsigned installers:

- `.dmg` for macOS on Apple silicon (ad hoc signature, no Apple Developer account, no notarization);
- NSIS `.exe` for Windows x64;
- `.deb` for Ubuntu x64 (22.04 and newer).

There is no built-in updater: to update, download the new version.

For prerequisites and commands, see [local-setup.md](local-setup.md).

## Build

Each operating system builds its own format only (`pnpm tauri build` with no option builds the formats listed in `bundle.targets`, which is handy on macOS):

```sh
pnpm tauri build --bundles dmg    # macOS
pnpm tauri build --bundles nsis   # Windows x64
pnpm tauri build --bundles deb    # Ubuntu x64
scripts/check-bundle.sh           # macOS only: mounts the .dmg (read-only) and checks Octogit.app: ad hoc signature, arm64, macOS 13 minimum, icon provided
```

With an argument, `scripts/check-bundle.sh <path>/Octogit.app` runs the same checks on that app folder without the `.dmg` or any mount. The tests in `src/livraison.test.ts` use it for the app content checks: `hdiutil` sometimes refuses to mount on the CI runner. Only one test mounts a real `.dmg`.

The installers are under `target/release/bundle/`:

- `dmg/Octogit_<version>_aarch64.dmg`
- `nsis/Octogit_<version>_x64-setup.exe`
- `deb/Octogit_<version>_amd64.deb`

The macOS application is at `target/release/bundle/macos/Octogit.app`. A local build without a tag keeps version `0.0.0`.

## Install

- macOS: open the `.dmg`, drag `Octogit.app` into `Applications`.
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

Releases are published on `jeanalexandre/octogit`. The workflow [`.github/workflows/release.yml`](../.github/workflows/release.yml) does the work; only the tag and the promotion are manual. The version comes from the tag (`vX.Y.Z`): there is no manual bump in `tauri.conf.json` or `Cargo.toml` any more (they are `0.0.0` in the repo; `package.json` is not concerned).

1. In [`CHANGELOG.md`](../CHANGELOG.md), rename the `## Unreleased` section to `## X.Y.Z`, then reopen an empty `## Unreleased` at the top. Commit.
2. Create the `vX.Y.Z` tag and push it. The workflow fails early if the `## X.Y.Z` section is missing or empty.
3. The workflow builds the three installers, then creates the release in one go, **always as a pre-release**, with the version's changelog and the first-launch steps for each operating system.
4. Have colleagues run the [manual verification checklist](#manual-verification-checklist) below on the pre-release.
5. Once the verification passes, promote by hand: release page › Edit › untick "Set as a pre-release" (or tick "Set as the latest release"), then Update release.

Project rule: for each story, `dev` adds its user-visible changes under "Unreleased" in `CHANGELOG.md`.

## Release retention

The workflow [`.github/workflows/conservation.yml`](../.github/workflows/conservation.yml) triggers on promotion to stable (`release` event of type `released`, or `published` for a release published directly as stable; runs are queued one after another, never in parallel). It keeps the installers of the promoted release and of the 3 previous ones (4 in total, stable versions ordered by version number) and deletes those of older stable releases.

- Only the installers (assets) are deleted: each release's page, changelog and tag remain.
- Pre-releases, drafts and withdrawn releases are neither counted nor touched.
- The purge only starts on promotion to stable: as long as the release stays a pre-release, nothing is deleted.
- The computation is done by `scripts/conservation-releases.mjs`. At the slightest doubt (empty list, promoted release not found among the stable ones) it deletes nothing and the job fails without undoing the release.

## Withdrawing a faulty release

On `jeanalexandre/octogit`: Releases › the release › **Delete** (the release disappears), or Edit › tick "Set as a pre-release" (it stays visible but Octogit ignores it). The tag may stay.

- The withdrawn release is no longer counted: at the next promotion, an older stable release enters the 4 that are kept.
- A purge that has already happened is final: deleted installers do not come back.
- To go back to an older build that is still kept, install the installer from its release.

## Manual verification checklist

Checklist (CA-2 and CA-3 of `distribuer-et-mettre-a-jour`), on macOS (Apple silicon), Windows x64 and Ubuntu x64:

- [ ] the pre-release page, opened while not signed in to GitHub, offers exactly three installers (`.dmg`, `.exe`, `.deb`), the changelog and the first-launch steps for the three operating systems;
- [ ] on a machine with neither Octogit nor build tools, install the installer taken from the release, following only those steps;
- [ ] Octogit launches and shows `Welcome` (macOS: CA-1 or CA-20 of `docs/specs/demarrer-un-depot.md`; Windows and Linux: CA-1 and CA-31 if Git is installed, CA-27 otherwise);
- [ ] the end-to-end journeys of the other specs pass, apart from per-system differences.
