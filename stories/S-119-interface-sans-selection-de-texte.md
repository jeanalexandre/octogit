# Story S-119 : Interface sans sélection de texte

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-119-interface-sans-selection-de-texte.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-119 (tranche valeur 33), aucune dépendance
- Critères couverts : `specs/organiser-l-espace.md` CA-24, CA-25, CA-26 (ajoutés le 22/12/2026, spec validée le 22/12/2026)
- Jobs servis : J-1, J-16
- Revue renforcée : non

## Objectif
Aucun texte de l'interface n'est sélectionnable (glisser, double ou triple clic, Cmd+A), sauf les champs de saisie, le Summary et la description de `CommitDetail`, le texte de `DiffView` et Ours et Theirs de `ConflictPane`, sans changer l'action du double-clic (checkout).

## Critères d'acceptation
- **organiser-l-espace CA-24** (ajouté le 22/12/2026) : Étant donné `History` avec des commits et des branches, quand je glisse le bord droit de l'en-tête d'une colonne refs, auteur, date ou SHA, le séparateur entre graphe et message ou le bord bas d'une section de `BranchSidebar`, en passant le pointeur sur des en-têtes, des lignes du graphe et des noms de branche, alors aucun texte n'est surligné pendant ni après le glisser ; quand je glisse le pointeur d'une ligne du graphe à une autre, ou sur les noms de `BranchSidebar`, alors aucun texte n'est surligné.
- **organiser-l-espace CA-25** (ajouté le 22/12/2026) : Étant donné le focus hors de tout champ de saisie, quand je double-clique ou triple-clique sur un nom de branche de `BranchSidebar`, une `RefLabel`, le message, l'auteur, la date ou le SHA d'une ligne du graphe, un en-tête de colonne, un libellé de la `Toolbar` ou d'un `Toast`, ou un texte de `Welcome`, `InteractiveRebase`, `ConflictResolver` (hors Ours et Theirs de `ConflictPane`), `ProfileSettings` ou d'un dialogue, alors aucun texte n'est surligné (l'action éventuelle du double-clic, checkout compris, a lieu comme sans cette règle) ; quand je tape Cmd+A sur chacun de ces écrans, alors aucun texte n'est surligné hors du message de `CommitDetail`, du texte d'un diff et du texte d'Ours et de Theirs.
- **organiser-l-espace CA-26** (ajouté le 22/12/2026) : Étant donné un champ de saisie (Summary et Description de `WorkingChanges`, saisie en ligne d'un nom, `SearchBox`, champs de `ProfileSettings`, Result de `ConflictPane`), quand j'y double-clique sur un mot, glisse sur son texte ou tape Cmd+A, alors le texte visé est surligné et Cmd+C le copie ; étant donné un commit sélectionné, quand je glisse sur le Summary ou la description affichés dans `CommitDetail`, alors ce texte est surligné et Cmd+C le copie ; étant donné un diff ouvert dans `DiffView`, ou un fichier en conflit ouvert dans `ConflictPane`, quand je glisse sur les lignes du diff, d'Ours ou de Theirs, alors leur texte est surligné et Cmd+C le copie.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test et dépôts d'exemple) ; à couper après usage
- Fichiers générés : aucun touché (`src/lib/bindings.ts` par `pnpm gen:bindings`, non concerné)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`) ; aucune couleur nouvelle
- Conventions : CSS natif, sans framework, styles propres au composant Svelte, règle globale dans `src/app.css` ; noms d'interface en anglais ; Conventional Commits en anglais ; entrée de changelog en français sous « Unreleased » de `CHANGELOG.md` (la story change ce que voit l'utilisateur) ; chaque critère couvert par au moins un test

## Contexte technique
- Règle de fond : `ux.md`, principe d'interaction 6 (révision du 21/12/2026, complétée le 22/12/2026) : aucun texte de l'interface n'est sélectionnable ; exceptions : champs de saisie, message de commit affiché dans `CommitDetail`, texte des diffs (`DiffView`), Ours et Theirs de `ConflictPane`.
- `src/app.css` : règles globales (`html, body`, `:focus-visible`). Point d'entrée naturel : `user-select: none` sur `html, body`, puis `user-select: text` sur les exceptions (`input`, `textarea`, `[contenteditable]`, et les zones de texte listées). `user-select` n'est posé aujourd'hui que dans `src/lib/screens/DiffView.svelte` (lignes ~677 et ~702, `none` sur des éléments à part, gouttières) : à garder, vérifier que le texte des lignes du diff reste `text`. Sous WebKit (Tauri macOS), vérifier si `-webkit-user-select` est nécessaire.
- Exceptions à rendre explicitement sélectionnables (`user-select: text`, la propriété `none` d'un ancêtre ne se lève que par un `text` posé plus bas) : `src/lib/components/CommitDetail.svelte` (Summary et description affichés ; la version éditable utilise `input` et `textarea`, ligne ~311-325, déjà des champs ; repérer le rendu en lecture seule du message), `src/lib/screens/DiffView.svelte` (lignes du diff), `src/lib/components/ConflictPane.svelte` (Ours et Theirs ; Result est un champ).
- Zones à vérifier comme non sélectionnables (CA-24, CA-25) : `src/lib/components/CommitGraph.svelte` (en-têtes, poignées de colonnes, séparateur graphe / message, lignes, `RefLabel`), `src/lib/components/BranchSidebar.svelte` (noms, bord bas des sections), `Toolbar.svelte`, `Toast.svelte` et `ToastLayer.svelte`, `src/lib/screens/Welcome.svelte`, `InteractiveRebase.svelte`, `ConflictResolver.svelte`, `ProfileSettings.svelte`, et les dialogues (`*Dialog.svelte`, `AboutDialog`, `ChangelogDialog`).
- Cmd+A : `user-select: none` suffit à ne rien surligner hors exceptions ; dans un champ, Cmd+A sélectionne son texte (CA-26).
- Le double-clic de checkout (`CommitGraph`, `BranchSidebar`, `RefLabel`) ne doit pas changer : ne pas ajouter de `preventDefault` sur `mousedown` pour contourner la sélection, qui perturberait focus et glisser. Préférer le CSS.
- Menu d'édition natif des champs (`open_edit_menu`, `docs/features/appearance-and-keyboard.md` ligne ~25) : inchangé.
- Tests existants proches à garder verts : `e2e/column-widths.spec.ts`, `e2e/graph-width.spec.ts`, `e2e/sidebar.spec.ts`, `e2e/sections.spec.ts`, `e2e/checkout.spec.ts`, `e2e/diff-view.spec.ts`, `e2e/conflict-resolver.spec.ts`, `e2e/amend-detail.spec.ts`, `e2e/working-changes.spec.ts`, `e2e/search.spec.ts`, `e2e/profiles.spec.ts`. Nouvelle spec e2e suggérée : `e2e/no-text-selection.spec.ts` (lecture de `window.getSelection().toString()` après gestes ; contrôle de `getComputedStyle(...).userSelect`).
- Écrans et composants de `ux.md` concernés : tous (règle globale) ; `History` (`ux/ecrans/history.md`) : `CommitGraph`, `BranchSidebar`, `CommitDetail`, `RefLabel`, `Toolbar` ; `DiffView` ; `ConflictResolver` et `ConflictPane` ; `Welcome` ; `InteractiveRebase` ; `ProfileSettings`. Section « Direction visuelle » de `ux.md` : sans effet (aucune couleur ni forme changée). Pas de maquette concernée.

## Interface à vérifier
- **Écrans et états** : `History` (glisser des bords de colonnes refs, auteur, date, SHA, du séparateur graphe / message, du bord bas d'une section de `BranchSidebar` ; glisser d'une ligne à l'autre ; double et triple clic sur nom de branche, `RefLabel`, message, auteur, date, SHA, en-tête, `Toolbar`, `Toast` ; Cmd+A ; Summary et description de `CommitDetail` sélectionnables et copiables) ; `WorkingChanges` (Summary, Description) ; `SearchBox` ; `DiffView` (texte sélectionnable) ; `ConflictResolver` (Ours, Theirs sélectionnables, Result champ) ; `Welcome`, `InteractiveRebase`, `ProfileSettings` et un dialogue (aucun surlignage au double clic ni Cmd+A) ; thèmes clair et sombre
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (fenêtre minimale)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web`)

## Tests à écrire d'abord
- [ ] organiser-l-espace CA-24 → `e2e/no-text-selection.spec.ts` : glisser la poignée d'une colonne refs, auteur, date, SHA, puis le séparateur graphe / message, puis le bord bas d'une section de `BranchSidebar`, avec le pointeur passant sur en-têtes, lignes et noms : `window.getSelection().toString()` vide pendant et après ; idem glisser d'une ligne du graphe à une autre et sur les noms de `BranchSidebar`
- [ ] organiser-l-espace CA-25 → `e2e/no-text-selection.spec.ts` : double et triple clic sur chaque cible listée (nom de branche, `RefLabel`, message, auteur, date, SHA, en-tête, libellé de `Toolbar`, `Toast`, textes de `Welcome`, `InteractiveRebase`, `ConflictResolver`, `ProfileSettings`, dialogue) : sélection vide ; le double-clic d'une branche ou d'une `RefLabel` fait toujours le checkout (`e2e/checkout.spec.ts` vert) ; Cmd+A sur chaque écran : sélection vide hors message de `CommitDetail`, diff, Ours et Theirs
- [ ] organiser-l-espace CA-26 → `e2e/no-text-selection.spec.ts` : double clic sur un mot, glisser et Cmd+A dans Summary, Description de `WorkingChanges`, saisie en ligne, `SearchBox`, champ de `ProfileSettings`, Result : texte surligné et copiable (Cmd+C, lecture du presse-papiers ou de `getSelection`) ; glisser sur Summary et description de `CommitDetail`, sur les lignes d'un diff, d'Ours et de Theirs : texte surligné et copiable

## Hors périmètre
- Aucun changement de geste, de menu (clic droit, menu d'édition natif), de focus clavier ou de mise en page.
- `ux.md`, `ux/`, `stack.md`, specs : déjà amendés ; ne pas les éditer.
- Aucun changement Rust, contrat ou dépendance.
- Pas de `preventDefault` sur les événements souris pour empêcher la sélection : CSS seulement.

## Documentation à mettre à jour
- `docs/features/appearance-and-keyboard.md` : décrire la règle (aucun texte sélectionnable ; exceptions : champs de saisie, message de `CommitDetail`, texte des diffs, Ours et Theirs), à côté de la ligne sur le menu d'édition des champs (~25).
- `CHANGELOG.md` : entrée en français sous « Unreleased » (le texte n'est plus surligné au redimensionnement des colonnes ni au double clic ; champs, message de commit, diffs, Ours et Theirs restent copiables).
- README et `.env.example` : aucun changement pour cette story (non relus en détail, aucun rattrapage constaté).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/no-text-selection.spec.ts`, `pnpm e2e e2e/column-widths.spec.ts`, `pnpm e2e e2e/graph-width.spec.ts`, `pnpm e2e e2e/sidebar.spec.ts`, `pnpm e2e e2e/checkout.spec.ts`, `pnpm e2e e2e/diff-view.spec.ts`, `pnpm e2e e2e/conflict-resolver.spec.ts`, `pnpm e2e e2e/amend-detail.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `d0a58ff`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 14 tests e2e, qualité et e2e liés verts ; rouge probant manquant sur CA-24 colonnes/lignes et CA-26 champs, diff, Ours/Theirs (sélectionnables par défaut) | — |
| 1 | reviewer | `stories/S-119-revue-1.md` : 1 mineur (exception des champs non prouvée sous WebKit, vérification manuelle) ; mutations : tests rouges sans la règle | validé |
| fin | story-runner | `pnpm e2e` complet vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) | — |

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (vérification manuelle sous WebKit des champs, du checkout et de Cmd+C) : action hors code, aucun test e2e ne peut l'exercer ; reportée dans `notes-production.md` « À faire par l'humain » (d'office).
