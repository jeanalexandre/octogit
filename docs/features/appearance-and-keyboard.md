# Appearance and keyboard

## Theme

- `ThemeSwitch`, in row 1 of the `History` `Toolbar`, chooses the theme in one click through three icons with no label: sun (Light), moon (Dark) and screen (System).
  - The theme name appears as a tooltip (`role="tooltip"`, on hover and keyboard focus) and serves as the accessible name. The icon of the active theme is the only one on a solid `brand` background.
  - The setting is global (all screens, dialogs and repositories) and applied without reloading. With System, Octogit follows the macOS appearance live.
  - It is kept in `preferences.json` (field `theme`: `dark`, `light` or `system`; absent: System).
  - The colors come from `src/lib/styles/tokens.css`, selected by the `data-theme` attribute of the document root (the effective theme: System becomes Dark or Light) and by `data-palette` (Neon, Kraken: the palette chosen for the effective theme).
- The arrow of `ThemeSwitch` opens a menu: Theme (Dark, Light, System), "Dark palette" and "Light palette" (Neon, Kraken, then the personal palettes of that side), a "Halo (dark theme only)" checkbox and "Edit palettes…". Esc or a click elsewhere closes it without changing anything.
  - Each theme has its own palette: choosing the palette of the theme on screen applies at once, choosing the other one is only remembered. When the effective theme changes (icon, menu, or the system with System), its palette comes with it. In the menu, each block is a named `group`, so that a screen reader tells the two "Neon" apart.
  - The palettes and Halo are global, applied live (`data-palette` and `data-halo` attributes of the root: the graph keeps its selection and scroll) and kept in `preferences.json`: `dark_palette` and `light_palette` (`neon`, `kraken` or the `id` of a personal palette; absent: Neon) and `halo` (boolean; absent: checked). Versions 6 to 8 of the file had a single `palette`: it is read as the palette of both themes.
  - Halo adds an outer glow, in the color of the element and tinting nothing underneath, to the graph elements (see "Graph of `History`" in [history-graph.md](history-graph.md)), to solid labels (not to the remote-only label nor to the branch recall, which stay glow-free), to the `brand` and `danger` action buttons and to the focus. It applies only with the dark effective theme: in light, the checkbox stays editable but has no effect, and the glow comes back with the dark theme if the box is checked.
- Every action button with a label carries a Lucide icon (16 px, 1.8 px stroke, no fill, color of the button's text) before its label, on all screens and dialogs.

## Personal palettes

- "Edit palettes…" opens `PaletteSettings` over `History`, which stays mounted underneath: Esc gives back the same selection and scroll. The shortcuts that open a repository, a clone or the profiles do nothing there, so that no draft is lost.
- The list shows Neon and Kraken, dark and light, read-only, then the personal palettes in alphabetical order. "New palette" starts a draft from any of them. "Copy from…" replaces the colors of one part, Interface (22 tokens) or Syntax (6).
- Only the preview (`PalettePreview`) takes the colors of the draft, so the editor stays readable whatever they are. A color being typed is ignored by the preview until it is a valid `#rrggbb`.
- Save needs a free name, valid colors and every contrast of the list in [tokens.md](../ux/tokens.md); otherwise it is disabled, with one reason in its tooltip. The check happens here only, never at launch.
- A palette is dark or light according to its `surface`, and is offered for that theme only. When a palette in use is deleted or changes side, its theme goes back to Neon.
- "Export…" writes a saved palette to a JSON file, "Import…" adds the palette of such a file, through the system's file picker. An imported palette goes through the same check as Save: it is saved and selected at once, or opens as an unsaved draft when a contrast is too low. A taken name gets a number ("Ocean 2"); nothing is replaced and no theme changes palette. A refused file (over 1 MB, not an Octogit palette, newer format, missing color…) shows the first cause in an error `Toast`. File format: [the spec](../specs/personnaliser-les-palettes.md), "Fichier d'une palette".
- Data: `palettes.json` (`version` 1, field `palettes`, each with `id`, `name` and `colors` by token name). A palette with a missing or invalid color is ignored but kept in the file; a file that cannot be read gives no palette and is never overwritten (Save then shows the error). How the colors are applied: "Palettes" in [architecture.md](../architecture.md).
- Tests: `src/lib/palette.test.ts`, `src/lib/paletteFile.test.ts`, `src/lib/screens/PaletteSettings.test.ts`, `src/App.palettes.test.ts`, `src-tauri/src/palettes.rs`, `e2e/palettes.spec.ts` (the system's file picker is replaced there: only a manual check covers it).

## Keyboard and contrast

- **On Windows and Linux, Ctrl replaces Cmd everywhere** (S-109):
  - In the documentation, every "Cmd" (Cmd+F, Cmd+Enter, Cmd+O, Cmd+Shift+C, Cmd+,) reads as Ctrl on these systems, and the `kbd` labels, `aria-keyshortcuts` and gestures follow (`⌘F` becomes `Ctrl+F`, `⌘⇧C` becomes `Ctrl+Shift+C`).
  - The system is read from `navigator` by `src/lib/modifier.ts` (`commandKey`, `shortcutLabel`); macOS keeps Cmd.
  - Cmd alone has no effect outside macOS, Ctrl alone has no effect on macOS.
  - Alt+↑ / Alt+↓, Esc, Enter, Tab and the arrows are the same everywhere.
- Fonts: the interface reads `--font-ui` and `--font-mono` (`src/app.css`). macOS keeps SF Pro and SF Mono; Windows and Linux take the system interface font (`system-ui`, Segoe UI) and a system monospace font (Consolas, DejaVu Sans Mono, Liberation Mono), at the same sizes, with no font file shipped.
- Right click (S-100):
  - The native menu of the web view (Reload, Inspect Element…) appears nowhere (a root `contextmenu` listener, `src/lib/contextMenu.ts`).
  - In an input field (text `input`, `textarea`, `contenteditable`), a native edit menu opens: Cut, Copy, Paste, Select All (command `open_edit_menu`, crate `platform`), with inapplicable entries disabled.
  - Elsewhere, no menu. The intended menus (`RefContextMenu`, column header) are unchanged.
- No text of the interface can be selected (S-119): no highlight when dragging a column edge, a separator or from one row to another, on double or triple click, or with Cmd+A. The double click keeps its action (checkout).
  - The rule is `user-select: none` on `html, body` in `src/app.css` (with the `-webkit-` prefix for WebKit); no mouse event is cancelled.
  - Exceptions, set to `user-select: text`: input fields (`input`, `textarea`, `contenteditable`, so Summary, Description, `SearchBox`, the `ProfileSettings` fields and Result), the commit message shown in `CommitDetail` (summary and description), the text of the diffs (`DiffView`), and Ours and Theirs of `ConflictPane`. Their text can be highlighted and copied with Cmd+C.
  - Test: `e2e/no-text-selection.spec.ts`.
  - Verified by hand in `pnpm tauri dev` only (native menu not covered by the end-to-end tests). Test: `src/lib/contextMenu.test.ts`.
- Everything can be done with the keyboard (S-56).
  - A context menu (`RefContextMenu`) opens with the menu key or Shift+F10 from a branch (sidebar), a commit (summary button), a tag, a stash or an unstaged file of `WorkingChanges`.
  - ↑ ↓ move through its entries (a disabled entry stays reachable and shows its reason, Enter does not run it), → opens the Reset submenu, ← closes it, Enter runs, Esc closes.
  - Merge and Rebase are launched from the source branch that has the focus; Enter on a branch of the sidebar checks it out.
- These work with the keyboard alone:
  - the toolbar branch picker (Enter, keyboard filter, ↑ ↓, Enter, Esc);
  - the branch choice menu of `CommitDetail`;
  - inline name entry (Enter confirms, Enter has no effect while an error is displayed, Esc cancels);
  - `InteractiveRebase` (↑ ↓, p r s f d, Alt+↑ ↓, buttons, Reset, Cancel, Start rebase);
  - `ConflictResolver` (files, Take this block, Conflict i / n, Keep ours / Keep theirs / Delete, Mark as resolved, Continue or Done, Abort, Esc or Back to graph);
  - `ThemeSwitch` (icons, arrow, menu, Halo checkbox);
  - `PaletteSettings` (list, menus with ↑ ↓, colors, Save, dialogs).
- Dialogs (`ResetHardDialog`, `DropStashDialog`, `DiscardDialog`, `DeleteWorktreeDialog`, `AbortMergeDialog`, `CloneDialog`, `IdentityMismatch` and the confirmations of Delete local, Delete from origin, Delete tag) place the focus on opening, trap Tab, close on Esc (= Cancel) and give the focus back to the element they were opened from (`src/lib/restoreFocus.ts`), menu included.
- In the `History` graph, ↑ / ↓ change the selected row (WIP first, no wrap-around) as long as the focus is not in a field, a menu, a dialog or `BranchSidebar` (S-73).
- Deselection (S-96):
  - A single isolated click on the selected row (commit, stash or WIP) deselects it, once the double-click window (500 ms) has elapsed: no more frame, right panel hidden, graph and refs, author, date, SHA columns unchanged, message column widened by the width of the panel.
  - A double-click (row, node, `RefLabel`, checkout included), a click followed by a click on a `RefLabel` and Enter / Space on the row never deselect it, not even for an instant.
  - Reselection by click, by search or by ↑ / ↓ (the first key, whichever its direction, takes the same row back; if it has disappeared, ↓ takes the first row and ↑ does nothing): the panel returns to its fixed width of 340 px. No gesture adjusts this width.
- Keyboard focus is always visible: a 2 px outline of the `--focus` color (`src/app.css`).
  - In dark theme with Halo, the focus glow adds to that of the solid buttons (`.primary`, `button.danger`, Commit of `WorkingChanges`, `Welcome` buttons) instead of replacing it.
  - The glow of the `brand` and `danger` action buttons and that of the focus is an outer light of 8 px, at 60 % opacity at the edge, which follows the outline and tints nothing underneath: two `box-shadow` layers with 8 px blur, no spread and no `inset` (one solid layer and one at 40 %), tokens `--halo-brand`, `--halo-danger`, `--halo-focus` of `tokens.css`.
  - Measurement: `e2e/keyboard.spec.ts` (CA-17), Neon and Kraken. CA-25 is checked by eye, with Halo checked then unchecked.
- WCAG AA contrast of the four combinations Neon / Kraken × dark / light is verified without dependencies:
  - `src/lib/styles/contrast.test.ts` measures every pair of `contrasts` (`src/lib/palette.ts`), the list that also validates a personal palette: 4.5:1 for texts, derived tints included, and 3:1 for lanes, icons, control borders and focus.
  - `e2e/contrast.spec.ts` measures the computed colors of real elements (date, labels, lane, field, focus, selector of a squash row of `InteractiveRebase`) in the four combinations, Halo checked and unchecked.
  - `e2e/keyboard.spec.ts` covers the keyboard paths.
