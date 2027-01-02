# Octogit

Octogit is a desktop Git client for macOS (Apple silicon and Intel), Windows x64 and Linux x64. It shows a repository's history as a lane graph and protects the commit identity according to the profile chosen for each repository.

Built with Tauri 2 (Rust core) and a Svelte 5 interface.

## Download

Installers (`.dmg`, `.exe`, `.deb`) are attached to each stable release. Pick yours on the latest release page:

<p align="center">
  <a href="https://github.com/jeanalexandre/octogit/releases/latest"><img alt="Download for macOS, Apple silicon (.dmg)" src="https://img.shields.io/badge/macOS_Apple_silicon-Download_.dmg-000000?style=for-the-badge&logo=apple&logoColor=white"></a>
  <a href="https://github.com/jeanalexandre/octogit/releases/latest"><img alt="Download for macOS, Intel (.dmg)" src="https://img.shields.io/badge/macOS_Intel-Download_.dmg-000000?style=for-the-badge&logo=apple&logoColor=white"></a>
  <a href="https://github.com/jeanalexandre/octogit/releases/latest"><img alt="Download for Windows (.exe)" src="https://img.shields.io/badge/Windows-Download_.exe-0078D4?style=for-the-badge&logo=windows&logoColor=white"></a>
  <a href="https://github.com/jeanalexandre/octogit/releases/latest"><img alt="Download for Ubuntu (.deb)" src="https://img.shields.io/badge/Ubuntu-Download_.deb-E95420?style=for-the-badge&logo=ubuntu&logoColor=white"></a>
</p>

**Which Mac do I have?** Open the Apple menu › **About This Mac**:

| About This Mac shows        | Installer                       |
| --------------------------- | ------------------------------- |
| **Chip**: Apple M1 or later | `Octogit_<version>_aarch64.dmg` |
| **Processor**: Intel        | `Octogit_<version>_x64.dmg`     |

All releases: [github.com/jeanalexandre/octogit/releases](https://github.com/jeanalexandre/octogit/releases).

The installers are not signed: the first launch needs a manual authorization on each system. See [First launch](docs/release.md#first-launch-downloaded-version). Octogit tells you in a banner when a newer stable version exists; it never installs anything by itself ([Update check](docs/features/update-check.md)).

## Documentation

### Setup and release

- [Local setup](docs/local-setup.md): prerequisites, installation, running, quality commands, data folder, repository layout.
- [Building and releasing](docs/release.md): building the installers, installing, publishing a release, release retention, withdrawing a faulty release.

### Features

- [Opening a repository](docs/features/opening-a-repository.md): Welcome, Git not found, recent repositories, clone.
- [Appearance and keyboard](docs/features/appearance-and-keyboard.md): theme, palette, halo, keyboard use and contrast.
- [History graph and repository actions](docs/features/history-graph.md): graph, columns, working changes, branches, diffs, staging, reset, cherry-pick, merge, rebase, tags.
- [Worktrees](docs/features/worktrees.md): list, open, switch between and delete the worktrees of a repository.
- [Automatic fetch](docs/features/fetch.md)
- [Update check](docs/features/update-check.md)
- [Push](docs/features/push.md)
- [Profiles](docs/features/profiles.md): identities, SSH keys, repository rules, identity protection.

On Windows and Linux, `Ctrl` replaces `Cmd` in every shortcut.
