# Story S-94 : Bande de ligne, survol et rappel de la branche

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-94-bande-de-ligne-et-survol.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-94 (tranche valeur 22) : « Ligne de commit et survol : bande teintée depuis le centre du nœud (7 % / 5 % dans la colonne du graphe, 14 % / 10 % dès le message), plus de trait ouvrant ; survol renforcé (24 % / 18 %, 12 % / 9 % dans le graphe), sans cadre ni lueur ; rappel translucide de la branche de la lane sur une ligne sans `RefLabel`, au survol et au focus, sans geste. Évolution de S-4 ». Dépend de S-93.
- Critères couverts : `specs/explorer-l-historique.md` CA-9 (évolution), CA-50, CA-51 (spec validée le 30/11/2026)
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Remplacer le trait ouvrant de chaque ligne du graphe par une bande teintée qui part du centre du nœud, la renforcer au survol sans cadre ni lueur, et rappeler en étiquette translucide la branche de la lane sur une ligne sans `RefLabel`.

## Critères d'acceptation
- **explorer-l-historique CA-9** (modifié le 30/11/2026) : Étant donné un graphe affiché, alors chaque ligne (commit, stash ou WIP) porte une bande teintée de la couleur de sa lane, qui part du centre de son nœud, passe sous les lanes situées à droite du nœud et va jusqu'à la colonne SHA ; dans la colonne du graphe, la bande est à 7 % de la couleur de la lane en thème sombre et 5 % en clair, puis à 14 % en sombre et 10 % en clair à partir de la colonne du message ; aucun trait de couleur n'ouvre la ligne ; deux branches voisines n'ont pas la même couleur de lane.
- **explorer-l-historique CA-50** (ajouté le 30/11/2026) : Étant donné une ligne non sélectionnée, quand je la survole, alors sa bande (CA-9) passe à 24 % de la couleur de sa lane en thème sombre et 18 % en clair à partir de la colonne du message, et à 12 % en sombre et 9 % en clair dans la colonne du graphe ; la ligne survolée ne porte ni cadre ni lueur, même avec Halo coché ; quand la souris la quitte, la bande revient aux valeurs de CA-9. Étant donné la ligne sélectionnée, quand je la survole, alors son aspect (CA-36) ne change pas.
- **explorer-l-historique CA-51** (ajouté le 30/11/2026) : Étant donné `feature/graph` sur le commit 9e1b7c4 et son premier parent b8e2d93 sans aucune `RefLabel`, quand je survole la ligne de b8e2d93, ou qu'elle reçoit le focus clavier, alors la colonne des refs de cette ligne affiche une étiquette « feature/graph » sans remplissage, au contour de la couleur de sa lane à 50 % d'opacité, au nom en couleur `muted` avec un contraste d'au moins 4,5:1 sur son fond, tronquée comme une `RefLabel` ; un double-clic sur cette étiquette ne fait aucun checkout et un clic droit dessus n'ouvre aucun menu de branche ; quand la ligne n'est plus survolée ni focalisée, l'étiquette disparaît. Étant donné une ligne qui porte une `RefLabel`, ou dont aucune branche n'est atteinte en remontant les premiers parents, alors aucune étiquette translucide n'apparaît.

## Décisions de l'humain
### Fiche (01/12/2026)
1. Rappel de la branche : quelles refs comptent quand le commit atteint en remontant les premiers parents en porte plusieurs, ou seulement une distante ou un tag : réponse a (décision de l'humain, 01/12/2026) : la branche locale la plus prioritaire selon `labelsByCommit` (courante, puis locale), puis une distante seule si aucune locale ; jamais un tag

### Après la revue 1
- Mineur 1 (coût linéaire de `recallFor` par survol) : pris en compte (pour information), rien d'obligatoire.
- Point « à décider » CA-41 (la spec cite encore « les lignes de commit » parmi les éléments qui portent la lueur Halo, alors que la bande et la ligne n'en portent plus ; la lueur de la colonne des refs est sur le fil `wire`) : réponse a (décision de l'humain, 01/12/2026) : amender CA-41 par `/ksm:spec` (plus de lueur sur les lignes, lueur sur le fil des refs seulement). Le code de S-94 tient déjà la règle : aucune story d'évolution.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`), seulement si un champ est ajouté côté Rust
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings`, seulement si `CommitView` reçoit un champ ; sinon aucun
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : CSS natif, sans framework ; styles propres au composant Svelte ; couleurs par les tokens existants, aucune couleur nouvelle (teintes par `color-mix` de `--lane` sur `--surface`, comme aujourd'hui) ; texte ≥ 12 px ; focus visible ; jamais d'information portée par la couleur seule ; aucune dépendance ajoutée ; composants Svelte au nom exact de `ux.md` ; graphe en liste virtualisée HTML, lanes en SVG par ligne (objectif 10 000 lignes en moins de 3 s, défilement à 60 images/s : aucun calcul coûteux par ligne affichée) ; noms d'interface en anglais.

## Contexte technique
- Specs et direction : `specs/explorer-l-historique.md` (CA-9, CA-36 pour l'aspect de la ligne sélectionnée, CA-50, CA-51) ; `ux/ecrans/history.md`, puces « Bande de la ligne » et « Survol d'une ligne » ; maquette `ux/maquettes/history.html`, section 10 ; `ux.md`, « Direction visuelle ».
- `src/lib/components/CommitGraph.svelte` (gros fichier : repérer par `git grep -n`, lire par zones). Aujourd'hui : `.row` (l. 771-777, `--tint` 14 % puis 10 % en clair l. 830-832, ligne de 34 px) ; `.band` (l. 868-877) en grille `grid-column: 3 / -1`, fond `var(--tint)`, 30 px de haut, donc après la colonne des lanes ; `.trait` (l. 879-887, 3 px, `box-shadow: var(--halo-row)`) présent dans la ligne WIP (l. 426) et la ligne de commit (l. 542) : à retirer. `.lanes` (colonne 2, `overflow: hidden`, `.node-slot` à `left: x(lane) - 12`, centre du nœud = `x(lane)`) ; `.fade` ; `.frame` (cadre sélectionné, `grid-column: 2 / -1`) ; `.band:has(.summary[aria-current="true"]) { background: transparent }` (l. 946) ; `.row.match .band` (surlignage de recherche, à garder) ; `.summary::after` (toute la bande cliquable). Colonnes : refs (180 px), graphe (`graphWidth`), message, auteur, date, SHA, masquables.
- Bande : dans la colonne du graphe, teinte à 7 % (5 % en clair) depuis `x(lane)` jusqu'au bord droit de la colonne, passant sous les lanes (SVG et nœud restent au-dessus) ; à partir de la colonne du message, teinte à 14 % (10 %) jusqu'à la dernière colonne visible. Ligne sélectionnée : les deux segments sont transparents (le fond du cadre `selection` passe dessous, comme aujourd'hui). Ligne WIP : même bande, depuis le centre du nœud WIP (`x(wipLane)`), couleur de sa lane. Lane coupée par la largeur du graphe (`x(lane) >= graphWidth`) : pas de segment dans la colonne du graphe, la bande du message reste.
- Survol : sur `.row` non sélectionnée seulement, 24 % / 18 % dès le message et 12 % / 9 % dans le graphe ; ni `outline`, ni cadre, ni `box-shadow` ; la zone survolée est toute la ligne (colonnes refs, graphe et message), pas seulement le bouton `.summary`. La ligne sélectionnée ne change pas à son survol.
- Repère de ligne dans les tests : `[data-trait]` sert aujourd'hui à dénombrer et cibler les lignes de commit (`[role="listitem"]:has([data-trait])`) dans `e2e/offline.spec.ts`, `refs-column.spec.ts`, `toast.spec.ts`, `fetch.spec.ts`, `tags.spec.ts`, `branch.spec.ts`, `contrast.spec.ts`, `appearance.spec.ts` (l. 315, 604-615), `graph.spec.ts` (l. 39-85 : couleur du trait comparée à celle du nœud) et dans `src/lib/screens/History.test.ts` (l. 562) ; `git grep -n "data-trait" -- e2e src` donne la liste complète. Le trait disparaît : remplacer partout par un seul attribut stable porté par la bande (ex. `data-band`) et adapter ces tests, sans changer leur objet. `graph.spec.ts` compare désormais la couleur de la bande à celle de la lane / du nœud.
- Halo : `src/lib/styles/halo.test.ts` l. 59 exige `.trait { box-shadow: var(--halo-row) }` : à adapter à la disparition du trait. `--halo-row` et le reste de `tokens.css` suivent ce que S-93 a laissé ; la bande et la ligne survolée ne portent aucune lueur (CA-50). Ne pas rouvrir la question S-93.1.
- Rappel de la branche : `src/lib/refLabels.ts` (`labelsByCommit`, rang courante > locale > distante > tag > stash) et `labelMap` de `CommitGraph` donnent les étiquettes d'une ligne ; `RefLabel.svelte` (variante pointillée `.remote` l. 299, `.synced`, `.ahead`) : ajouter une variante de rappel (contour de `--lane` à 50 %, sans fond, nom en `--muted`, même troncature, non interactive : élément sans bouton, sans `onclick`, `ondblclick` ni `oncontextmenu` ; pas de nouveau composant, `ux.md` ne le prévoit pas). Affichage dans `.refs` (`data-refs`) d'une ligne sans `RefLabel` ni saisie en ligne (`inline`), au survol de la ligne ou quand son bouton `.summary` a le focus (`focusedDate` suit déjà ce focus) ; retiré dès que ni survol ni focus. Ne pas construire de fil (`wire`) vers le nœud pour le rappel.
- Branche de la lane : en remontant les premiers parents depuis le commit de la ligne, première ligne qui porte une étiquette de branche. `CommitView` (`src/lib/bindings.ts` l. 534, source `src-tauri/src/launch.rs` l. 21, mise en page `crates/git/src/graph.rs`, où `commit.parents` est lu l. 116) ne porte ni identifiants de parents ni lien vers la ligne parente, seulement `lane`, `color` et `edges` : dev choisit entre déduire la chaîne du premier parent à partir des `edges` et de l'ordre des lignes, ou ajouter un champ (identifiant du premier parent) côté Rust puis `pnpm gen:bindings` ; dans les deux cas, le calcul se fait à la demande pour la seule ligne survolée ou focalisée, jamais pour toutes les lignes. Si un champ est ajouté, le noter dans le Journal (contrat `CommitView`). Choix des refs retenues : voir la question 1.
- `src/lib/components/CommitNode.svelte` : nœud rond, `node-slot` ; non modifié sauf si la bande l'exige.
- Contraste : `e2e/contrast.spec.ts` (déjà au point pour `.summary` et `.frame`) : y ajouter le contraste du nom de l'étiquette de rappel (`muted` sur son fond) ≥ 4,5:1 dans les deux thèmes et les deux palettes.
- Tests unitaires existants à lire : `src/lib/components/CommitGraph.test.ts`, `src/lib/components/RefLabel.test.ts`.

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair (Neon et Kraken) : bande d'une ligne de commit, d'un stash et de la ligne WIP, du nœud jusqu'à la colonne SHA (colonne SHA visible puis masquée) ; ligne survolée (non sélectionnée, puis sélectionnée) ; ligne sans `RefLabel` survolée puis focalisée au clavier, avec rappel de la branche ; ligne avec `RefLabel` et ligne sans branche atteignable (aucun rappel) ; ligne de résultat de recherche ; Halo coché : aucune lueur sur la ligne survolée.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-9 → e2e `graph.spec.ts` : par ligne (commit, stash, WIP), segment de la colonne du graphe à 7 % (5 % en clair) de la couleur de la lane, partant du centre du nœud (bord gauche ≈ `x(lane)`), segment dès le message à 14 % (10 %), aucun élément `.trait` ; deux lanes voisines de couleurs différentes ; unitaire `CommitGraph.test.ts` : plus de `[data-trait]`, présence de la bande sur chaque ligne
- [ ] explorer-l-historique CA-50 → e2e `graph.spec.ts` : survol d'une ligne non sélectionnée : 24 % / 18 % (message) et 12 % / 9 % (graphe), aucun `box-shadow` ni cadre, Halo coché compris ; retour aux valeurs de CA-9 à la sortie de la souris ; ligne sélectionnée : aspect identique avec et sans survol
- [ ] explorer-l-historique CA-51 → e2e `refs-column.spec.ts` (jeu : `feature/graph` sur 9e1b7c4, premier parent b8e2d93 sans étiquette) : survol puis focus clavier de la ligne de b8e2d93 affichent « feature/graph » (contour à 50 %, sans fond, nom `muted`) ; double-clic : aucun checkout ; clic droit : aucun `RefContextMenu` ; sortie du survol et du focus : étiquette retirée ; ligne avec `RefLabel` et ligne sans branche atteinte : aucune étiquette de rappel ; `contrast.spec.ts` : 4,5:1 ; unitaire `RefLabel.test.ts` / `CommitGraph.test.ts` : variante de rappel non interactive et chaîne de premiers parents (merge : premier parent suivi, pas le second)

## Hors périmètre
- Lueur Halo de la bande, de la ligne et de la colonne des refs (S-93), et sa question S-93.1, tranchée b le 01/12/2026 : S-93 ne reprend pas les lignes de commit ni la colonne des refs ; leur lueur est à reprendre ici.
- Lane du WIP à gauche de la courante, largeur du graphe figée (S-95) ; désélection par clic simple et panneau masqué (S-96) ; colonnes redimensionnables (S-97) ; description bornée (S-98) ; couleurs du rebase interactif (S-99) ; clic droit sans menu natif (S-100).
- La forme et le contenu des `RefLabel` réelles, `RefContextMenu`, le cadre et le fond de la ligne sélectionnée (CA-36), le surlignage de recherche.
- Une dépendance, `ux.md`, `stack.md`, `ux/`, specs, nouvelles couleurs.

## Documentation à mettre à jour
- `README.md`, ligne ~54 (« Halo ») : « les lignes de commit (trait de couleur de la lane) » devient faux avec la disparition du trait ; à mettre en cohérence avec ce que S-93 aura écrit (sans trancher S-93.1). Ligne ~53 (description du graphe) : ajouter la bande depuis le centre du nœud, son renforcement au survol et le rappel translucide de la branche.
- Rattrapage : aucun écart constaté ; `.env.example` : aucune (variables inchangées).

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-94
- Branche : story/S-94, base : main (a4a79a8)
- Fichier d'environnement local : .env.local (créneau 1 : OCTOGIT_PORT=1421, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-94/.dev-data/slot-1)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/graph.spec.ts`, `e2e/refs-column.spec.ts`, `e2e/contrast.spec.ts`, `e2e/appearance.spec.ts`, `e2e/graph-arrows.spec.ts`, `e2e/wip-node.spec.ts`, `e2e/keyboard.spec.ts`, et chaque spec dont le repère `[data-trait]` a été remplacé)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `a4a79a8` (merge-base main, calculée dans le worktree)

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev (passage 1) | terminé ; vérifications vertes (hors `tokens.test.ts` connu) ; pas de champ ajouté à `CommitView` (chaîne des premiers parents déduite des `edges`) ; fixture `recall` ajoutée | — |
| 2 | reviewer (revue 1) | `stories/S-94-revue-1.md` : 1 mineur, 1 point à décider (CA-41) | validé |
| 3 | run de fin | `pnpm e2e` complet : vert (745 tests, code de sortie 0) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié) | — |
