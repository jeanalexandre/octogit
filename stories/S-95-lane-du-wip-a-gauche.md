# Story S-95 : Lane du WIP à gauche de la lane de la courante, largeur du graphe figée

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-95-lane-du-wip-a-gauche.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-95 (tranche valeur 22) : « Lane du WIP immédiatement à gauche de la lane de la courante (courante et lanes suivantes décalées d'un cran, lanes à gauche immobiles), trait pointillé et coude sans aucun croisement ; largeur du graphe figée quand la ligne WIP apparaît, lane coupée avec le fondu. Évolution de S-74 ». Dépend de S-94.
- Critères couverts : `specs/explorer-l-historique.md` CA-39 (évolution), CA-54 (spec validée le 30/11/2026)
- Jobs servis : J-1, J-2
- Revue renforcée : non

## Objectif
Donner à la ligne WIP sa propre lane, immédiatement à gauche de celle de la courante (la courante et les lanes suivantes sont décalées d'un cran, les lanes de gauche restent en place), reliée par un trait pointillé et un coude qui ne croisent aucune lane, sans changer la largeur du graphe quand la ligne WIP apparaît.

## Critères d'acceptation
- **explorer-l-historique CA-39** (modifié le 30/11/2026) : Étant donné un arbre propre où la branche A occupe la première lane, la courante `feature/profiles` la deuxième et la branche B la troisième, quand la ligne WIP apparaît, alors la lane du WIP devient la deuxième, immédiatement à gauche de la lane de la courante, la courante passe en troisième et B en quatrième, et A reste dans la première ; aucune lane ne passe entre la lane du WIP et celle de la courante. Le nœud WIP, dans sa lane, est un cercle vide au contour en pointillés de la couleur de la lane de la courante, sans initiales ; un trait en pointillés de cette couleur descend dans la lane du WIP jusqu'à la ligne du dernier commit de la courante, puis rejoint son nœud par un coude ; ce trait ne croise ni ne recouvre aucune autre lane. Quand l'arbre redevient propre, alors ni lane WIP, ni nœud WIP, ni trait ne sont affichés, et A, la courante et B reprennent la première, la deuxième et la troisième lane.
- **explorer-l-historique CA-54** (ajouté le 30/11/2026) : Étant donné un dépôt ouvert sur arbre propre et la colonne du graphe à sa largeur par défaut, quand la ligne WIP apparaît, alors la largeur de la colonne du graphe et la position du séparateur ne changent pas ; une lane qui n'y tient plus est coupée avec le fondu au bord, comme toute lane coupée ; quand je double-clique ensuite sur le séparateur, alors la largeur par défaut est recalculée en comptant la lane du WIP.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`), seulement si la mise en page est touchée côté Rust
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` par `pnpm gen:bindings` seulement si `CommitView` change ; ce n'est pas attendu)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : CSS natif, sans framework ; styles propres au composant Svelte ; couleurs par les tokens existants, aucune couleur nouvelle ; texte ≥ 12 px ; focus visible ; jamais d'information portée par la couleur seule ; 3:1 pour lanes et nœuds ; aucune dépendance ajoutée ; composants Svelte au nom exact de `ux.md` ; graphe en liste virtualisée HTML, lanes en SVG par ligne (10 000 lignes en moins de 3 s, défilement à 60 images/s : aucun calcul coûteux par ligne affichée) ; `camelCase` en TypeScript ; noms d'interface en anglais.

## Contexte technique
- Specs et direction : `specs/explorer-l-historique.md` (CA-39, CA-54) ; `ux/ecrans/history.md`, puce « Ligne WIP et lane » ; maquette `ux/maquettes/history.html`, section 10 (« Update of 30/11/2026 — WIP lane… ») ; `ux.md`, « Direction visuelle ».
- Dépend de S-94 : la bande de ligne part de `x(lane)` du nœud de la ligne (commit, stash, WIP) ; elle doit suivre la lane affichée (décalée) et non la lane de la mise en page. Si S-94 n'est pas encore fusionnée dans la base, lire l'état réel du fichier avant d'éditer (`.trait` et `data-trait` y sont remplacés par la bande).
- `src/lib/components/CommitGraph.svelte` (gros fichier : repérer par `git grep -n`, lire par zones). Aujourd'hui, la ligne WIP n'a pas de lane propre : `wipLane = headCommit?.lane` (l. 317), nœud WIP sur la lane de HEAD, ligne `.row.wip` (l. 409-440 : petit trait `.link` de mi-hauteur à bas de ligne), trait pointillé `.wip-link-layer` / `data-wip-link` (l. 611-625 : vertical de `x(wipLane)` du haut de la liste jusqu'au haut du nœud du dernier commit de la courante, `wip-link-gap` + `wip-link-line`, passe devant les lanes croisées, hauteur `wipLinkHeight` l. 312), `x = (lane) => 16 + lane * LANE` (l. 183), `path(edge)` (l. 324-336), nœuds en `x(commit.lane)` (l. 518-530), arêtes `commit.edges` (l. 523-527).
- Décalage : `CommitView` (`lane`, `color`, `edges` `from` / `to`) vient de `crates/git/src/graph.rs` (`layout`) sans connaître le WIP. Le décalage d'un cran de toute lane dont l'indice est ≥ la lane de la courante (nœuds, `from` et `to` des arêtes, tronçons `through`) vaut seulement quand `wip` est affiché ; il se fait de préférence à l'affichage (fonction de projection de lane appliquée à `commit.lane` et aux `edges` dans `CommitGraph`, sans toucher à `CommitView` ni à Rust), calculée une fois, pas par ligne coûteuse. Arbre propre : aucune projection, lanes d'origine. Les couleurs (`color`) ne changent pas : le décalage ne doit pas recolorer une lane. Le nœud WIP se tient sur la lane d'origine de la courante (soit juste à gauche de la courante décalée) ; le trait descend dans cette lane jusqu'à la ligne du dernier commit de la courante, puis un coude rejoint son nœud (décalé d'un cran à droite) : le trait ne croise plus rien, donc le contour de la couleur du fond (`wip-link-gap`) n'a plus de lane à interrompre ; garder le trait devant les lanes seulement s'il le faut encore, sinon le simplifier. Le coude sur la ligne du dernier commit se dessine avec le style des tronçons existants (`path`, rayon 8). Aucune lane (ni son tronçon) ne doit passer dans la lane du WIP entre la ligne WIP et celle du dernier commit de la courante.
- Largeur (CA-54) : `src/lib/graphWidth.ts` (`lanesWidth(commits)`, `defaultGraphWidth`, `clampGraphWidth`) et `CommitGraph.svelte` l. 199-256 (`lanes`, `frozen`, `graphWidth`, `cut`, `resetWidth`). `frozen` est calculé une fois à l'ouverture du dépôt (zone mesurée, `settled`) et n'est pas recalculé à l'apparition du WIP : c'est ce qui fige la largeur et le séparateur. La lane ajoutée par le WIP, qui ne tient plus dans cette largeur, est coupée comme toute lane coupée (`x(lane) < graphWidth`, `cut`, fondu `.fade`). `resetWidth` (double-clic) recalcule `defaultGraphWidth(lanes, zone)` : `lanes` doit alors compter une lane de plus quand le WIP est affiché. Les lanes de gauche et la largeur affichée ne bougent pas à l'apparition du WIP ; ne pas faire de `lanes` (donc de `frozen`) une valeur qui réagit à l'apparition du WIP, hors du double-clic. `aria-valuemax` du séparateur (l. 637) suit `lanes`.
- `src/lib/components/CommitNode.svelte` : nœud WIP (prop `wip`, `data-wip`) ; sans changement attendu.
- Hors CommitGraph, `src/App.svelte` l. 334 (`laneOf`) lit `commit.lane` pour une couleur (`% 6`) : la projection d'affichage ne change pas `CommitView`, rien à y faire.
- Tests existants à lire et adapter : `src/lib/components/CommitGraph.test.ts` (7 occurrences de WIP), `e2e/wip-node.spec.ts` (CA-39 : trait pointillé devant la lane croisée, lane interrompue, l. 30-90 ; ce test change d'objet : plus de croisement, voir ci-dessous), `e2e/graph-arrows.spec.ts`, `e2e/graph.spec.ts` (performance, reste vert ; largeur par défaut), `e2e/keyboard.spec.ts`, `e2e/appearance.spec.ts` (WIP et halo), `e2e/working-changes.spec.ts`, `e2e/stash.spec.ts`, `e2e/reset.spec.ts` (`git grep -n "data-wip\|wipLane\|wip-link" -- e2e src` donne la liste).
- Fixtures (`fixtures/lib.sh`, usage `sh <script> <dossier>` via `e2e/helpers.ts`) : `fixtures/wip.sh` (3 commits sur `main`, WIP, une seule lane) et `fixtures/wip-crossing.sh` (merge octopus, HEAD sur `a`, trait WIP qui croisait une lane). Il faut un dépôt où A occupe la première lane, la courante la deuxième et B la troisième, avec changements non commités : compléter `wip-crossing.sh` ou ajouter `fixtures/wip-lanes.sh`, et le noter dans le README (section des fixtures, ligne ~94).
- Hors lueur : lueur Halo du nœud et du trait WIP inchangée (S-75, S-93).

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair (Neon et Kraken) : arbre propre (A, courante, B en lanes 1, 2, 3) puis ligne WIP apparue (lane WIP en 2, courante en 3, B en 4, A immobile) ; nœud WIP pointillé, trait pointillé et coude jusqu'au dernier commit de la courante sans croisement ; lane qui n'y tient plus coupée avec le fondu, séparateur à la même position ; double-clic sur le séparateur (largeur recalculée avec la lane du WIP) ; arbre redevenu propre (lanes d'origine) ; WIP sélectionné (cadre) ; Halo coché.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-39 → unitaire `CommitGraph.test.ts` : avec `wip`, nœud WIP sur la lane d'origine de la courante, courante et lanes suivantes décalées d'un cran (nœuds et arêtes), lanes de gauche inchangées, aucune arête dans la lane du WIP entre la ligne WIP et la ligne du dernier commit de la courante ; sans `wip`, lanes d'origine ; e2e `wip-node.spec.ts` (dépôt A / courante / B avec changements non commités) : positions x des nœuds, trait en `stroke-dasharray` de la couleur de la courante, aucune autre lane sur son tracé, coude jusqu'au nœud de la courante ; arbre propre : ni nœud ni trait, lanes d'origine
- [ ] explorer-l-historique CA-54 → e2e (`graph.spec.ts` ou `wip-node.spec.ts`) : arbre propre, largeur de la colonne du graphe et position du séparateur notées, apparition du WIP (modification d'un fichier), mêmes valeurs ; lane coupée avec le fondu quand elle ne tient plus ; double-clic sur le séparateur : largeur recalculée plus large d'une lane si la lane tient dans la limite (40 % de la zone) ; unitaire sur `graphWidth.ts` / `CommitGraph.test.ts` : le recalcul compte la lane du WIP

## Hors périmètre
- La bande de ligne et le survol (S-94), le rappel de la branche ; la lueur Halo (S-93, S-75) ; désélection (S-96) ; colonnes redimensionnables (S-97).
- La logique d'apparition de la ligne WIP (S-67), la forme du nœud WIP pointillé (S-74), `RefLabel`.
- `CommitView`, la mise en page Rust (`crates/git/src/graph.rs`) et `bindings.ts`, sauf si le décalage à l'affichage se révèle impossible (alors : le noter dans le Journal, contrat `CommitView`, et `pnpm gen:bindings`).
- Une dépendance, `ux.md`, `stack.md`, `ux/`, specs, nouvelles couleurs.

## Documentation à mettre à jour
- `README.md`, ligne ~54 (Halo : « le trait du WIP ») à garder juste ; section du graphe de `History` : lane propre du WIP à gauche de la courante (courante et suivantes décalées), trait pointillé et coude sans croisement, largeur du graphe inchangée à l'apparition du WIP ; section des fixtures (ligne ~94) si une fixture est ajoutée ou `wip-crossing.sh` changé (« Dépôt dont une autre lane croise le trait WIP » devient faux si le trait ne croise plus rien).
- Rattrapage : aucun écart constaté de plus ; `.env.example` : aucune (variables inchangées). Les lignes du README liées à S-94 (bande, survol) sont à la charge de S-94.

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-95
- Branche : story/S-95, base : main (e142666)
- Fichier d'environnement local : .env.local (créneau 1 : OCTOGIT_PORT=1421, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-95/.dev-data/slot-1)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/wip-node.spec.ts`, `e2e/graph.spec.ts`, `e2e/graph-arrows.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/appearance.spec.ts`, `e2e/working-changes.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `e1426668bc538ef7d754fb7dc877ed9586112b2a` (merge-base main, calculée par le runner)

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : lane WIP projetée à l'affichage, trait + coude, largeur figée ; tests, lint, build, e2e liés verts (seul `tokens.test.ts` rouge, S-99, décision de l'humain). Écarts : `wip-crossing.sh` remplacée par `wip-lanes.sh`, `wip-link-gap` supprimé | n/a |
| 1 | reviewer | `stories/S-95-revue-1.md` : 1 mineur (arête de merge vers une lane ≥ courante croise la lane du WIP et le trait) | validé |
| 2 | dev | bloqué, aucun fichier modifié : le mineur 1 demande de changer la mise en page Rust (voir Décisions) | n/a |
| fin | runner | run de fin : `pnpm e2e` complet vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé depuis la référence) | n/a |

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (trait du WIP croisé par une arête de merge) : traiter (d'office) : passage 2. Le trait ne doit croiser aucune lane (CA-39).
- Passage 2 (dev) bloqué : le croisement est inévitable sans changer la mise en page Rust / `CommitView` (hors périmètre). Mineur 1 : non traité, va dans « À décider » (d'office), la story continue. Question S-95.1 : réponse a (décision de l'humain, 02/12/2026) : accepter et documenter la limite (déjà dans `notes-production.md`) ; aucune story d'évolution ; limite consignée dans `notes-production.md`. Options : 1) accepter et documenter (proposée) ; 2) interrompre le trait au croisement par un contour de la couleur du fond (nouvelle story) ; 3) changer la mise en page Rust (nouvelle story).
- Captures non vues par le reviewer : pris en compte (pour information).
