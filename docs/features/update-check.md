# Update check

- Octogit reads, read-only, the public releases API of `jeanalexandre/octogit` (no account or token) at launch, then every 24 h (Rust timer, `update-available` event).
  - Drafts and pre-releases are ignored.
  - The most recent stable release strictly greater than the installed version (`semver` comparison of the `vX.Y.Z` tag) is shown in `UpdateBanner` ("Octogit 1.3.0 is available.", `Open release page`, close ×) below the other banners, on all screens.
  - Nothing is downloaded or installed, and no setting (frequency, disabling) exists.
- A failed automatic check (offline, GitHub unreachable, invalid response, no full answer within 10 s) is silent: no banner and no message, the next check retries.
  - Once closed, the banner does not come back during the session, even after a 24 h check.
  - The closing is not written to disk, so the banner comes back at the next launch as long as the installed version stays older.
- `Open release page` only opens `https://github.com/jeanalexandre/octogit/releases/…` (command `open_release_page`, `opener` plugin called by `crates/platform`).

## Manual check

- "Check for updates" in `AboutDialog` runs the same command as the launch check (`check_update`). The command returns an error for a failed check and `null` for "up to date": the launch check ignores the error, `AboutDialog` shows it.
- The result is shown in the dialog only: "Octogit 1.3.0 is available." (with "What's new" and `Open release page`), "Octogit is up to date." or "Could not check for updates.". It lives in the component, so a reopened dialog shows none.
- Only one manual check runs at a time: a dialog closed then reopened during a check waits for the same answer.
- A version found shows or updates the banner, unless it was closed during the session. A successful check that finds nothing removes the banner and the changelog (withdrawn release). A failure changes nothing.
- The 24 h timer is not shifted.
- `ChangelogDialog` opened from `AboutDialog` covers it: `AboutDialog` becomes `inert`, ignores Escape and Tab, and takes the focus back on "What's new".

## Changelog

- "What's new" (banner or `AboutDialog`) opens `ChangelogDialog`: the changelogs of all stable versions published since the installed one, from the most recent to the oldest (the `body` text of each release, passed through unchanged by `crates/update`), in a scrolling area of at most 240 px.
- The body is rendered as Markdown by `markdown-it` with `html: false` (raw HTML is displayed as text, never interpreted; types declared in `src/markdown-it.d.ts`).
- A link in the changelog opens in the system browser through the command `open_changelog_link` (`https://` only, `opener` plugin called by `crates/platform`), never in the webview.
- The versions displayed are those of the last check; a release withdrawn during the session stays displayed until the next check that still finds a release, or a successful manual check (known limitation).
- Changelog tests: `src/lib/components/ChangelogDialog.test.ts`, `e2e/update-changelog.spec.ts`.

## Testing

- In test (never a real call to GitHub): `OCTOGIT_RELEASES_URL` replaces the API address and `OCTOGIT_UPDATE_INTERVAL_MS` the 24 h cadence.
- In `pnpm dev:web`: `?releases_url=<url>`, `?update_interval_ms=<ms>` and `?app_version=<version>` (read by `src/web-bridge.ts`, no effect in the shipped application).
- Tests: `crates/update/tests/update.rs` (local HTTP server), `src/lib/components/UpdateBanner.test.ts`, `src/lib/components/AboutDialog.test.ts`, `src/App.update.test.ts`, `e2e/update-banner.spec.ts`.
