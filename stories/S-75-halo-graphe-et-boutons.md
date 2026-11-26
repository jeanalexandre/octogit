# Story S-75 : Halo sur tout le graphe et lueur des boutons d'action d'au moins 8 px à 60 %

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-75-halo-graphe-et-boutons.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-75 (tranche valeur 17)
- Critères couverts : `specs/choisir-l-apparence.md` CA-8 (évolution), CA-17 ; `specs/explorer-l-historique.md` CA-41
- Jobs servis : J-15, J-1
- Revue renforcée : non

## Objectif
En thème effectif sombre avec Halo coché, les lanes, nœuds (WIP et stash compris), lignes de commit, colonne des refs, cadre de la ligne sélectionnée et trait du WIP portent une lueur, et la lueur des boutons d'action `brand` / `danger` et du focus d'un bouton s'étend sur au moins 8 px à 60 % d'opacité au départ ; Halo décoché ou thème clair : aucune lueur.

## Critères d'acceptation
- **choisir-l-apparence CA-8** (modifié le 26/11/2026) : Étant donné le thème sombre et Halo coché, alors les étiquettes de branche pleines, les boutons d'action `brand`, `danger` et le focus, ainsi que les éléments du graphe listés par `specs/explorer-l-historique.md` CA-41 (lanes, nœuds dont WIP et stash, lignes de commit, colonne des refs, ligne sélectionnée, trait du WIP) portent une lueur ; Halo décoché, aucune lueur n'est affichée.
- **choisir-l-apparence CA-17** (ajouté le 26/11/2026) : Étant donné le thème sombre et Halo coché, dans chacune des deux palettes, alors la lueur de chaque bouton d'action `brand` et `danger`, et celle du focus d'un bouton, s'étend sur au moins 8 px autour du bouton, avec une opacité d'au moins 60 % à son départ.
- **explorer-l-historique CA-41** (ajouté le 26/11/2026) : Étant donné le thème effectif sombre et Halo coché, alors les lanes, les nœuds (WIP et stash compris), les lignes de commit, la colonne des refs, le cadre de la ligne sélectionnée et le trait du WIP portent une lueur ; Halo décoché ou thème effectif clair, aucun de ces éléments ne porte de lueur.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test, dépôts d'exemple)
- Fichiers générés : aucun (`src/lib/bindings.ts` non touché)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md` ; les variables `--halo-*` y sont déjà, bloc `:root[data-halo="on"][data-theme="dark"]`)
- Conventions : CSS natif, couleurs et lueurs par tokens seulement (les composants n'utilisent que les variables `--halo-*`) ; graphe en liste virtualisée HTML, tronçon de lanes en SVG par ligne, 60 images/s et 10 000 commits en moins de 3 s (une lueur par `filter` SVG ou `box-shadow` ne doit pas dégrader le défilement) ; interface en anglais ; focus visible, jamais la couleur seule, contraste AA (3:1 lanes, nœuds, focus) dans les quatre combinaisons Neon / Kraken × sombre / clair ; `camelCase` en TypeScript.

## Contexte technique
- Dépend de S-73 (cadre de sélection unique Graph à SHA) et S-74 (nœud WIP pointillé et trait WIP) : la lueur porte sur leurs éléments ; si leur code n'est pas encore là, lire leurs fiches `stories/S-73-cadre-de-selection-et-fleches.md` et `stories/S-74-noeud-wip-pointille.md` (hors lueur, elles la laissent à S-75). Aucun point « reporter vers S-75 » dans les fiches existantes.
- `src/lib/styles/tokens.css` (l. ~111-125) : `--halo-lane: none` / `drop-shadow(0 0 3px currentColor)`, `--halo-brand: 0 0 12px color-mix(in srgb, var(--brand) 70%, transparent)`, `--halo-danger: 0 0 10px color-mix(in srgb, var(--danger) 55%, transparent)` (55 % : sous le seuil de 60 % de CA-17), `--halo-focus: 0 0 10px var(--focus)`. Aucun de ces jetons n'est dans `ux/tokens.md` (grep vide) : relire ce fichier avant d'y toucher, garder `tokens.css` et `ux/tokens.md` cohérents si ce dernier décrit le Halo. Jetons à ajouter pour les nœuds, lignes, colonne des refs, cadre ; tous `none` hors thème sombre ou Halo décoché.
- `src/app.css` (l. 12-16 et 35-51) : `:focus-visible` avec `--halo-focus` ; `.primary` et `button.danger` avec `--halo-brand` / `--halo-danger` ; cumul avec le focus (S-56) à conserver. Vérifier que chaque bouton d'action `brand` et `danger` y passe, y compris ceux avec leur propre `box-shadow` : `src/lib/components/WorkingChanges.svelte` (l. ~425), `src/lib/screens/Welcome.svelte` (l. ~364), `src/lib/components/ThemeSwitch.svelte` (l. ~184, 190), `src/lib/components/RefLabel.svelte` (l. ~268-280, étiquettes pleines, déjà lueur 8 px à 55 %, relire la règle CA-8).
- `src/lib/components/CommitGraph.svelte` : lanes déjà lueur (`path { color: var(--lane); filter: var(--halo-lane) }`, l. ~788-795) ; à ajouter : nœuds (`CommitNode`, WIP, stash `.node-slot`), lignes de commit (`.row` / `.band`), colonne des refs (`.refs`, l. ~869), cadre de la ligne sélectionnée (S-73), trait du WIP (S-74). Ligne WIP `.row.wip` ; `CommitNode` rendu l. ~400 (WIP) et ~506. Pour un nœud SVG ou HTML : `drop-shadow` / `box-shadow` par token.
- `src/lib/components/CommitNode.svelte` : nœuds, WIP (`.node.wip`) et stash (carré à icône d'archive) ; lueur de la couleur de la lane (`currentColor`).
- Écrans : `ux/ecrans/history.md` (puces « Sélection et clavier », « Ligne WIP et lane », « Halo », 26/11/2026), `ux/ecrans/communs.md` (`ThemeSwitch`, `RefLabel`), maquette `ux/maquettes/history.html`, section « Direction visuelle » de `ux.md`.
- Tests existants à compléter : `src/lib/components/CommitGraph.test.ts`, `CommitNode.test.ts`, `RefLabel.test.ts`, `src/lib/styles/contrast.test.ts` (la lueur ne doit pas changer les contrastes) ; e2e : `e2e/appearance.spec.ts` (Halo, `dataset(page, "halo")`), `e2e/keyboard.spec.ts` (l. ~800-855, `shadowOf` / `shadowOn` : mesure du `box-shadow` des boutons, à adapter à la nouvelle valeur), `e2e/contrast.spec.ts` (quatre combinaisons, Halo coché et décoché), `e2e/graph.spec.ts` (performance, doit rester vert). Fixtures : `fixtures/wip.sh` (WIP), un dépôt avec stash, et celui de S-74 si ajouté.
- Mesure de CA-17 : lire le `box-shadow` calculé d'un bouton `.primary` et `button.danger` (rayon de flou et étalement ≥ 8 px, alpha ≥ 0,6) dans Neon et Kraken, thème sombre, Halo coché ; même mesure au `:focus-visible`.

## Interface à vérifier
- **Écrans et états** : `History` en thème sombre, Halo coché : lanes, nœuds (commit, WIP, stash), lignes de commit, colonne des refs, ligne sélectionnée encadrée, trait du WIP, tous avec lueur · Halo décoché (aucune lueur) · thème clair (aucune lueur) · palettes Neon et Kraken · boutons d'action `brand` et `danger` (par exemple Commit dans `WorkingChanges`, `ResetHardDialog`) et focus clavier d'un bouton, avec la lueur d'au moins 8 px à 60 %
- **Tailles d'écran** : 1 500×900 (portable, plein écran), 1 280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` par `pnpm dev:web` (port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] choisir-l-apparence CA-8 → test composant : étiquette pleine, nœuds et éléments du graphe portent la lueur en `data-theme="dark"` + `data-halo="on"`, aucune en `data-halo="off"` ; e2e : bouton `brand` / `danger` et focus avec lueur, aucune Halo décoché
- [ ] choisir-l-apparence CA-17 → e2e : `box-shadow` calculé de `.primary`, `button.danger` et de leur `:focus-visible` : flou ≥ 8 px, alpha ≥ 0,6, en Neon et en Kraken sombre
- [ ] explorer-l-historique CA-41 → test composant `CommitGraph` / `CommitNode` (lueur sur lanes, nœud commit, WIP, stash, ligne de commit, colonne des refs, cadre sélectionné, trait WIP ; aucune Halo décoché ni en thème clair) ; e2e sur dépôt avec WIP, stash et ligne sélectionnée, styles calculés dans les trois états (sombre Halo coché, sombre décoché, clair)

## Hors périmètre
- Structure et forme du cadre de sélection (S-73), du nœud et du trait WIP, de la `RefLabel` de la courante (S-74) : seule leur lueur est ici.
- Palettes, `ThemeSwitch` et sa case Halo (S-47, S-48), mémorisation du réglage.
- Cumul de la lueur de focus sur les boutons pleins (S-56) : à conserver, pas à refaire.
- Tout changement du cœur Rust ou des commandes Tauri.

## Documentation à mettre à jour
- README, section « Graphe de `History` » (l. ~50-60) : Halo sur tout le graphe (lanes, nœuds dont WIP et stash, lignes, colonne des refs, cadre de sélection, trait du WIP), absent en thème clair ou Halo décoché ; section « Clavier et contraste » : lueur d'au moins 8 px à 60 % des boutons d'action et du focus d'un bouton, si le README décrit la lueur actuelle (l. 47).
- `.env.example` : aucune variable ajoutée ; rattrapage : rien constaté à ce stade (le dev vérifie).

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint`, `pnpm format:check`, `pnpm audit:deps`, `pnpm e2e` (parcours touchés), `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `350d720`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 10 fichiers, tests/lint/build verts, e2e ciblés verts ; `--halo-danger` 55 % à 70 % | — |
| 1 | reviewer | CA-8, CA-17, CA-41 couverts, aucun problème | validé (`stories/S-75-revue-1.md`) |
