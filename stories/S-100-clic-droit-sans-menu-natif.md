# Story S-100 : Clic droit sans menu natif de la vue web, menu d'édition dans les champs de saisie

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-100-clic-droit-sans-menu-natif.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-100 (tranche valeur 22)
- Critères couverts : `specs/explorer-l-historique.md` CA-53
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Supprimer le menu natif de la vue web (Reload, Inspect Element…) au clic droit sur tous les écrans et dialogues par un écouteur `contextmenu` racine, et ouvrir dans les champs de saisie un menu d'édition natif Cut, Copy, Paste, Select All (API Menu de Tauri, crate `platform`), les menus prévus restant inchangés.

## Critères d'acceptation
- **explorer-l-historique CA-53** (ajouté le 30/11/2026) : Étant donné n'importe quel écran ou dialogue d'Octogit, quand je fais un clic droit n'importe où, alors le menu natif de la vue web (Reload, Inspect Element…) n'apparaît jamais ; sur un élément qui a un menu prévu (`RefContextMenu`, en-tête de colonnes de CA-13), ce menu s'ouvre ; dans un champ de saisie (`SearchBox`, Summary, Description, saisie en ligne de nom, champs des dialogues et de `ProfileSettings`), un menu de quatre entrées s'ouvre : Cut, Copy, Paste, Select All, les entrées sans objet désactivées (ex. Cut et Copy sans texte sélectionné) ; partout ailleurs (zone vide du graphe, barre d'aide, `Toolbar` hors champ, texte de `CommitDetail`, `FetchStatus`, fond d'un dialogue), aucun menu ne s'ouvre.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]`
- Environnement local : `pnpm tauri dev` (seul moyen de voir le menu natif ; sert sur le port 1420, un seul à la fois) ; `pnpm dev:web` (interface sur `http://localhost:1420`, sans fenêtre Tauri : pas de menu natif)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (aussi régénéré par `pnpm tauri dev`), jamais édité à la main
- Conventions : un seul écouteur `contextmenu` posé à la racine de l'application ; les menus prévus (`RefContextMenu`, en-tête de colonnes) restent des composants Svelte ; menu natif d'édition par l'API Menu de Tauri, entrées prédéfinies Cut, Copy, Paste, Select All (état et presse-papiers gérés par le système, aucun code de presse-papiers), appelé depuis le crate `platform` ; aucune dépendance ajoutée ; commandes et événements Tauri dans `src-tauri` sans logique (la logique va dans `platform`) ; types TypeScript des commandes générés par `tauri-specta` ; `snake_case` en Rust, `camelCase` en TypeScript ; test de bout en bout non applicable à CA-53 (`stack.md` : menu natif et clic droit non couverts, vérification manuelle dans `pnpm tauri dev`, exception à « chaque critère couvert par un test »)

## Contexte technique
- `src/main.ts` monte `App` (`mount(App, { target: document.getElementById("app")! })`) ; `src/App.svelte` est la racine : poser l'écouteur `contextmenu` racine à l'un de ces deux endroits (de préférence un module dédié testable, ex. `src/lib/contextMenu.ts`, installé au montage). Il appelle `preventDefault()` sur tout clic droit sans arrêter la propagation ; seuls les menus prévus ouvrent quelque chose.
- Menus prévus à ne pas casser : `src/lib/components/RefLabel.svelte`, `CommitGraph.svelte`, `BranchSidebar.svelte`, `WorkingChanges.svelte`, `src/lib/screens/History.svelte` et `App.svelte` (`openRefMenu`, `openCommitMenu`, `openFileMenu`, en-tête de colonnes du graphe) écoutent déjà `contextmenu` ; `src/lib/menuKey.ts` (`menuEventAt`) fabrique un `contextmenu` synthétique pour la touche menu et Maj+F10 : l'écouteur racine le reçoit aussi. Sur ces éléments, l'écouteur racine ne doit ni empêcher leur menu de s'ouvrir ni ouvrir en plus le menu d'édition.
- Champ de saisie : `input` de texte (`type` texte, recherche, mot de passe, email, URL…, pas case à cocher, bouton radio, bouton), `textarea` et élément `contenteditable` (`SearchBox`, Summary et Description de `WorkingChanges` et `CommitDetail`, saisie en ligne de nom de `RefLabel`, champs de `CloneDialog`, `ProfileSettings` et des autres dialogues). Sur ces champs seulement, appeler la commande d'ouverture du menu d'édition ; ailleurs, rien.
- Rust : `crates/platform/src/lib.rs` (dépend déjà de `tauri = "2"`, `tauri-plugin-clipboard-manager`, `tauri-plugin-dialog`, `tauri-plugin-opener`) reçoit une fonction qui construit le menu (`tauri::menu::Menu` avec `PredefinedMenuItem::cut`, `copy`, `paste`, `select_all`) et l'ouvre sous le pointeur de la fenêtre (`popup`). Aucune nouvelle crate : le module `menu` de `tauri` est déjà fourni.
- `src-tauri/src/commands.rs` : nouvelle commande fine (modèle : `copy_install_command`, ligne 46) qui appelle la fonction de `platform` ; l'enregistrer dans la liste de `src-tauri/src/lib.rs` (autour de la ligne 76, `commands::copy_install_command`) ; régénérer `src/lib/bindings.ts` par `pnpm gen:bindings`. Contrôler `src-tauri/capabilities/default.json` (`core:default` : vérifier que le popup du menu est permis, sinon ajouter la seule permission nécessaire).
- `src/web-bridge.ts` : pont de `pnpm dev:web` et de Playwright ; il répond aux commandes Tauri (modèle : `copy_install_command`, ligne 172). Ajouter la nouvelle commande en no-op pour que `dev:web` et les e2e ne cassent pas sur un clic droit dans un champ.
- Les 3 menus de `README.md` (« Clavier et contraste », « Graphe de `History` ») décrivent le clic droit des menus prévus : ne pas les modifier.

## Interface à vérifier
- **Écrans et états** : `History` (zone vide du graphe, barre d'aide, `Toolbar` hors champ, `FetchStatus`, texte de `CommitDetail` : aucun menu ; `SearchBox`, Summary et Description de `WorkingChanges` : menu d'édition ; clic droit sur une `RefLabel`, un commit, un fichier non indexé, l'en-tête de colonnes : menu prévu inchangé) ; un dialogue (`CloneDialog` : champs en menu d'édition, fond en aucun menu) ; `ProfileSettings` (champs en menu d'édition) ; `Welcome` (aucun menu)
- **Tailles d'écran** : 1500×900 (plein écran du portable au bureau et du second écran à la maison, `ux.md` « Contexte d'usage »), 1280×720 (minimum de `stack.md`)
- **Adresse** : sans objet pour le menu natif : il n'existe que dans la fenêtre Tauri lancée par `pnpm tauri dev` (le navigateur de `pnpm dev:web` sur `http://localhost:1420` ne montre pas les menus natifs et ne sert qu'à vérifier l'absence de régression des menus prévus)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-53 → Vitest sur l'écouteur racine : un `contextmenu` sur une zone vide est `defaultPrevented` et n'appelle pas la commande d'édition ; sur `input` texte, `textarea` et `contenteditable` il est `defaultPrevented` et appelle la commande une fois ; sur case à cocher et bouton, aucun appel ; sur un élément qui a un menu prévu (composants existants), le menu prévu s'ouvre toujours et la commande n'est pas appelée (tests des composants existants verts : `RefLabel.test.ts`, `BranchSidebar.test.ts`, `History.test.ts`)
- [ ] explorer-l-historique CA-53 → test Rust dans `crates/platform` si la construction du menu se teste sans fenêtre (sinon pas de test : exception de `stack.md`)
- [ ] explorer-l-historique CA-53 → vérification manuelle dans `pnpm tauri dev`, consignée dans le Journal : aucun menu Reload / Inspect sur un écran et sur un dialogue ; menu de quatre entrées dans `SearchBox`, Summary, Description, saisie en ligne de nom, champ de `CloneDialog` et de `ProfileSettings` ; Cut et Copy désactivés sans sélection ; ailleurs, aucun menu ; `RefContextMenu` et menu de l'en-tête de colonnes s'ouvrent comme avant

## Hors périmètre
- Tout changement aux menus prévus (`RefContextMenu`, en-tête de colonnes) ou à leur clavier (touche menu, Maj+F10)
- Entrées de menu autres que Cut, Copy, Paste, Select All ; code de presse-papiers propre ; nouvelle dépendance
- Test e2e du menu natif (non couvert, `stack.md`) ; dépendance de comparaison d'image
- Les autres stories de la valeur 22 (S-93 à S-99)

## Documentation à mettre à jour
- README : ajouter une ligne (section « Graphe de `History` » ou « Clavier et contraste ») : clic droit sans menu natif de la vue web partout ; menu d'édition Cut, Copy, Paste, Select All dans les champs de saisie ; vérifié à la main dans `pnpm tauri dev` seulement.
- `.env.example` : aucune variable ajoutée ; à jour.
- Rattrapage : aucun constaté.

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-100
- Branche : story/S-100, base : main (6f8e776)
- Fichier d'environnement local : .env.local (créneau 2 : OCTOGIT_PORT=1422, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-100/.dev-data/slot-2)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` (vérifie aussi `pnpm check`), plus les tests ciblés des composants à menu prévu (`pnpm test:js src/lib/components/RefLabel.test.ts`, `pnpm test:js src/lib/components/BranchSidebar.test.ts`, `pnpm test:js src/lib/screens/History.test.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Vérification manuelle de CA-53 faite dans `pnpm tauri dev` et consignée au Journal
- [ ] Verdict du reviewer : **validé**

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (test d'intégration avec un vrai composant à menu prévu) : traiter (d'office).
- Mineur 2 (`input` `readonly` ou `disabled` : pas de menu d'édition) : traiter (d'office).
- Vérification manuelle de CA-53 dans `pnpm tauri dev` : à décider, à faire par l'humain (aucun agent ne peut ouvrir la fenêtre) ; la story continue sans elle.
- `pnpm e2e` complet et `capabilities/default.json` : pris en compte (pour information).

## Journal
- Référence : `6f8e776` (merge-base de main et HEAD)

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué : `pnpm test` rouge sur `tokens.test.ts` (ux/tokens.md 23 tokens, tokens.css 22 : `rebase-squash` de S-99, déjà sur main 6f8e776) et `working_tree.rs` (watcher, instable en worktree) ; reste : contrôle `capabilities/default.json`, vérification manuelle | — |
| 2 | dev | terminé : tests ❌ seulement `tokens.test.ts` (préexistant, S-99, accepté d'office) ; lint, build, e2e liés ✅ ; `capabilities/default.json` inchangé (commande applicative) ; vérification manuelle CA-53 dans `pnpm tauri dev` à faire par l'humain | — |
| 3 | dev | terminé : mineurs 1 et 2 traités (readonly/disabled, test `RefLabel` réel) ; tests ❌ seulement `tokens.test.ts` (S-99) ; lint, build ✅ | — |
| fin | story-runner | run de fin : `pnpm e2e` (727 tests) vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) ; notes de production complétées | — |
| 3 | reviewer | revue 2, `stories/S-100-revue-2.md` : aucun problème, mineurs levés ; vérification manuelle à l'humain | validé |
| 2 | reviewer | revue 1, `stories/S-100-revue-1.md` : 2 mineurs, vérification manuelle à l'humain | validé |
