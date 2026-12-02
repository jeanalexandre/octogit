# Story S-93 : Halo en vraie lueur

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-93-halo-vraie-lueur.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-93 (tranche valeur 22) : « Halo en vraie lueur : lumière extérieure de la couleur de l'élément, dégradée de 60 % à 0 sur 8 px, qui suit le contour, sans rien teinter sous l'élément ni au-delà (étiquettes, boutons, focus en `box-shadow` à flou seul, étalement d'au plus 1 px ; lanes et nœuds SVG en `drop-shadow`). Vérification manuelle de CA-25, Halo coché puis décoché (`stack.md`). Évolution de S-75 et S-92 »
- Critères couverts : `specs/choisir-l-apparence.md` CA-25, CA-17, CA-24 (CA-17 et CA-24 : évolutions du 30/11/2026, seconde révision ; spec validée le 30/11/2026)
- Jobs servis : J-15
- Revue renforcée : non

## Objectif
Remplacer la lueur actuelle du Halo (flous de 6 à 12 px, opacités de 35 à 70 %, `inset` sous la colonne des refs) par une lumière extérieure de la couleur de l'élément, dégradée de 60 % d'opacité au bord à 0 à 8 px, qui suit le contour et ne teinte rien sous l'élément ni au-delà.

## Critères d'acceptation
- **choisir-l-apparence CA-25** (ajouté le 30/11/2026) : Étant donné le thème sombre, dans chacune des deux palettes, pour chaque élément qui porte une lueur selon CA-8 (étiquette pleine, bouton d'action, focus, lane, nœud, ligne de commit, colonne des refs, cadre de la ligne sélectionnée, trait du WIP), en comparant le même écran Halo coché puis décoché : (a) les pixels de l'élément lui-même, fond compris, sont identiques ; (b) les pixels situés à plus de 8 px du bord de l'élément sont identiques ; (c) dans les 8 px autour du bord, seule s'ajoute la couleur de l'élément, à 60 % d'opacité au bord, en décroissance vers 0 à 8 px, sans zone d'opacité constante de plus de 1 px de large ; (d) deux points situés à la même distance du bord ont la même opacité, de sorte que la lueur suit le contour de l'élément (ronde autour d'un nœud rond, arrondie autour d'une `RefLabel`) et ne forme aucun rectangle ni aucune bande teintés autour d'une `RefLabel`, d'un nœud ou d'un bouton.
- **choisir-l-apparence CA-17** (modifié le 30/11/2026, seconde révision) : Étant donné le thème sombre et Halo coché, dans chacune des deux palettes, alors la lueur de chaque bouton d'action `brand` et `danger` hors `Toolbar`, et celle du focus d'un bouton, s'étend sur 8 px autour du bouton, avec une opacité de 60 % au bord du bouton, selon CA-25 ; pour les cinq boutons d'action de la `Toolbar`, la lueur, de même étendue et de même opacité, entoure le rectangle de 32 px de haut du bouton (Fetch / Pull et Push : `specs/synchroniser.md` CA-26 ; Stash et Pop : `specs/preparer-un-commit.md` CA-32 ; Branch : CA-24).
- **choisir-l-apparence CA-24** (modifié le 30/11/2026, seconde révision) : Étant donné `History`, alors le bouton Branch du groupe de la ligne 2 de la `Toolbar` est un rectangle de 32 px de haut, la hauteur de `SearchBox`, avec une icône de 16 px devant son libellé « Branch » de 12 px, sur une seule ligne, et 10 px de marge intérieure de chaque côté. En thème sombre avec Halo, une lueur de 8 px, à 60 % d'opacité au bord du bouton, entoure ce bouton, selon CA-25.

## Décisions de l'humain
### Fiche
1. Périmètre de CA-25 : lignes de commit, colonne des refs, cadre de la ligne sélectionnée et trait du WIP : réponse b (décision de l'humain, 01/12/2026). S-93 ne couvre que la liste du plan (étiquettes, boutons, focus, lanes et nœuds). Les lignes de commit, la colonne des refs, le cadre de sélection et le trait du WIP gardent leur lueur actuelle, sans y toucher (donc `--halo-refs` et son `inset` restent) ; S-94 ou S-95 les reprendront. CA-25 n'est donc vérifié ici que pour la liste du plan ; ignore ci-dessous toute consigne qui touche ces quatre éléments.
2. `tokens.test.ts` rouge sur `main` (jeton `rebase-squash` absent de `tokens.css`, attribué à S-99) : réponse a (décision de l'humain, 01/12/2026). Le test reste rouge jusqu'à S-99 ; S-93 n'ajoute aucune couleur ; le reviewer en est informé.

### Après la revue 2
- Mineur 1 (lueur de lane à 72-83 % au bord au lieu de 60 %, trait de 2 px) : non traité (d'office) : le reviewer constate qu'un `drop-shadow` simple ne fait pas mieux sur un trait fin sans dépasser 8 px ; à juger à l'œil par l'humain, Halo coché. Va dans « À décider » (conserver, ou demander un autre empilement) et dans les limites acceptées de `notes-production.md`.
- Point « pour l'humain » de la revue (lane plus vive que boutons et étiquettes) : pris en compte (pour information).
- Question S-93.3 (lueur des lanes à 72-83 % au bord au lieu de 60 %) : réponse a (décision de l'humain, 02/12/2026) : conserver l'empilement actuel, à juger à l'œil Halo coché ; aucune story d'évolution.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust sans objet (aucun code Rust)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; lueur par les variables `--halo-*`)
- Conventions : CSS natif, sans framework ; lueur Halo (stack.md, 01/12/2026) : `box-shadow` en flou seul, étalement d'au plus 1 px, pour étiquettes, boutons et focus (il suit le rayon et ne teinte rien sous l'élément) ; `filter: drop-shadow` pour les lanes et nœuds SVG du graphe ; couleur et réglage par variables CSS des tokens ; l'étalement (`spread`) qui crée une zone teintée uniforme est abandonné ; aucune dépendance de comparaison de pixels ; aucune couleur nouvelle ; texte ≥ 12 px ; focus visible. CA-25 est vérifié à la main, à l'œil, Halo coché puis décoché (exception à « chaque critère couvert par un test », stack.md) ; CA-17 et CA-24 gardent leurs tests.

## Contexte technique
- Spec : `specs/choisir-l-apparence.md` (Objectif, CA-8 pour la liste des éléments, CA-25). Direction : `ux.md`, « Direction visuelle » (lueur = lumière extérieure, jamais un fond) ; `ux/ecrans/history.md`, puce « Halo » ; maquette `ux/maquettes/history.html`, sections 1 et 9. Détail par élément du graphe : `specs/explorer-l-historique.md` CA-41.
- `src/lib/styles/tokens.css` (l. 110-138) : bloc `:root` des `--halo-*` à `none`, et `:root[data-halo="on"][data-theme="dark"]` qui les pose. Aujourd'hui : `--halo-lane: drop-shadow(0 0 3px currentColor)`, `--halo-brand: 0 0 12px … 70 %`, `--halo-danger: 0 0 10px … 70 %`, `--halo-focus: 0 0 10px var(--focus)`, `--halo-node`/`--halo-row: 0 0 6px currentColor`, `--halo-refs: inset 0 0 8px … 35 %` (teinte l'intérieur : à supprimer), `--halo-frame: 0 0 8px var(--focus)`. À refaire : 8 px exactement, 60 % au bord, décroissance vers 0 à 8 px, sans plateau de plus de 1 px (un `box-shadow` ou `drop-shadow` unique de flou 8 px donne un dégradé gaussien dont l'opacité au bord est environ la moitié de l'opacité de la couleur : choisir couleur, flou et empilement pour que le bord mesure 60 % et que 8 px mesure 0 ; régler à l'œil et par mesure de pixels hors dépôt).
- Éléments qui consomment les variables : `src/app.css` (l. 15, 37-50 : focus et boutons `brand` / `danger` globaux) ; `src/lib/components/ActionSquare.svelte` (l. 107, 122, 134 : cinq boutons de la `Toolbar`, rectangle de 32 px, S-92) ; `ThemeSwitch.svelte` (l. 225, 247) ; `WorkingChanges.svelte` (l. 457, 462) ; `src/lib/screens/Welcome.svelte` (l. 364, 373) ; `RefLabel.svelte` (l. 282-296 : lueur codée en dur `0 0 8px … 55 %` sur `.synced` et `.ahead`, hors variables : à passer par un jeton) ; `CommitNode.svelte` (l. 67-76 : `.node::after`, `box-shadow: var(--halo-node)`, nœud HTML rond, `inset: -2px`) ; `CommitGraph.svelte` (l. 858-860 `path { filter: var(--halo-lane) }` SVG ; l. 884-886 `.trait` avec `--halo-row` ; l. 941 `.frame` avec `--halo-frame` ; l. 959-965 `.refs::before` avec `--halo-refs`).
- Pièges : `box-shadow` d'un élément est dessiné sous les enfants et peut être coupé par un `overflow: hidden` ou masqué par un voisin (vérifier que 8 px de lueur ne sont pas rognés, notamment le bouton Branch et les boutons de la ligne 2, et les nœuds du graphe) ; `drop-shadow` sur un SVG est limité à la boîte du SVG (marge à prévoir pour que 8 px ne soient pas coupés) ; la lueur ne doit jamais teinter le fond de l'élément (pixels de l'élément identiques Halo coché ou décoché, CA-25 a) : retirer tout `inset` et tout fond teinté par `--halo-*`.
- Tests unitaires existants à adapter : `src/lib/styles/halo.test.ts` (l. 38-40 exigent `≥ 60` % ; l. 80 interdit `drop-shadow(` dans `CommitGraph` et `CommitNode` : à revoir) ; `src/lib/styles/contrast.test.ts` si les jetons changent.
- e2e existants à adapter : `e2e/appearance.spec.ts` (CA-8 l. 436 : lueur sur lane, étiquette, segment `brand`, focus), `e2e/toolbar.spec.ts` (lueur, ~l. 180), `e2e/contrast.spec.ts`, `e2e/keyboard.spec.ts` (focus et lueur), `e2e/helpers.ts`.
- Conséquences : S-75 a posé les variables `--halo-*` et la lueur du graphe, S-92 a migré celle des boutons sur le rectangle de 32 px ; les deux restent, seule la nature de la lueur change.

## Interface à vérifier
- **Écrans et états** : `History` en thème sombre, Halo coché puis décoché, Neon et Kraken : étiquettes de branche pleines (`RefLabel`), cinq boutons de la `Toolbar` (dont Branch), autres boutons `brand` et `danger` (Commit, Welcome « Open folder »), focus clavier d'un bouton, lanes et nœuds du graphe (commit, WIP, stash), et, selon la réponse à la question 1, lignes de commit, colonne des refs, cadre de la ligne sélectionnée, trait du WIP ; thème clair : aucune lueur. Contrôle à l'œil : aucune zone ni bande teintée sous ou autour d'une `RefLabel`, d'un nœud ou d'un bouton ; lueur ronde autour d'un nœud, arrondie autour d'une `RefLabel` ; rien au-delà de 8 px.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] choisir-l-apparence CA-25 → vérification manuelle, Halo coché puis décoché (pas de test, stack.md) ; garde-fou unitaire dans `src/lib/styles/halo.test.ts` : aucun `--halo-*` ne porte d'`inset` ni d'étalement de plus de 1 px, chaque lueur est de 8 px, `--halo-refs` ne teinte plus l'intérieur
- [ ] choisir-l-apparence CA-17 → `halo.test.ts` : `--halo-brand`, `--halo-danger`, `--halo-focus` de 8 px à 60 % au bord ; e2e `appearance.spec.ts` / `toolbar.spec.ts` : dans les deux palettes, la lueur des boutons et du focus est présente en sombre avec Halo, absente Halo décoché ou en clair, et la couleur de l'élément
- [ ] choisir-l-apparence CA-24 → e2e `toolbar.spec.ts` : bouton Branch de 32 px de haut, icône de 16 px devant « Branch » de 12 px, marge de 10 px, lueur de 8 px à 60 % en sombre avec Halo (la forme est tenue par S-92 : le test ne vérifie ici que la lueur)

## Hors périmètre
- La forme des boutons (S-92), le comportement de toute action, `ThemeSwitch` (hors son focus et sa lueur).
- Survol et bande d'une ligne de commit, rappel de la branche, lane du WIP, désélection, colonnes : S-94 à S-97.
- Une dépendance de comparaison de pixels, `ux.md`, `stack.md`, `ux/`, specs, crates Rust, `bindings.ts`, nouvelles couleurs.

## Documentation à mettre à jour
- `README.md`, ligne ~48 : « La lueur des boutons d'action `brand` et `danger` et celle du focus s'étendent sur au moins 8 px, à au moins 60 % d'opacité au départ » : 8 px, 60 % au bord, lumière extérieure qui suit le contour ; ligne ~39 (description du Halo) : préciser que la lueur est extérieure, de la couleur de l'élément, sans rien teinter dessous ; ligne ~54 (« Halo » du graphe) : jetons et tests à jour (retrait de la lueur intérieure de `--halo-refs` s'il est supprimé).
- `README.md`, ligne ~109 : mention « lueur Halo autour du bouton » à garder cohérente.
- Rattrapage : aucun écart constaté ; `.env.example` : aucune (variables inchangées).

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-93
- Branche : story/S-93, base : main (6f8e776)
- Fichier d'environnement local : .env.local (créneau 1 : OCTOGIT_PORT=1421, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-93/.dev-data/slot-1)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/appearance.spec.ts`, `e2e/toolbar.spec.ts`, `e2e/contrast.spec.ts`, `e2e/keyboard.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué : `tokens.test.ts` rouge sur la base (jeton `--rebase-squash` de `ux/tokens.md` absent de `tokens.css`, attribué à S-99) ; reste du travail fait (8 fichiers, lint, build, 131 e2e verts) ; `DiffViewWorking.test.ts` expire sous charge, vert seul ; question posée à l'humain | — |
| 2 | dev | `--halo-lane` : 3 `drop-shadow(0 0 2px)` (nul à 9 px, 72 % au bord) ; test « lane glow » borné ; seul rouge : `tokens.test.ts` (décision n°2) ; lint, format, build, 131 e2e verts | — |
| fin | story-runner | run de fin : `pnpm e2e` (727 tests) vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) | — |
| 2 | reviewer | revue 2 : bloquants 1 et 2 levés ; 1 mineur (lane 72-83 % au bord), consigné ; `stories/S-93-revue-2.md` | validé |
| 1 | reviewer | revue 1 (reprise après réponse a de la question 2, `dev` non relancé) : 2 bloquants (`--halo-lane` : 3 `drop-shadow` chaînés dépassent 8 px ; test « lane glow » ne prouve pas la borne) ; `stories/S-93-revue-1.md` | à corriger |
