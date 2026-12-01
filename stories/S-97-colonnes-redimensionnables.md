# Story S-97 : Colonnes refs, auteur, date et SHA redimensionnables

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-97-colonnes-redimensionnables.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-97 (tranche valeur 22) : « Colonnes refs, auteur, date et SHA redimensionnables par le bord droit de leur en-tête, largeurs mémorisées globalement, double-clic au défaut, minimum : largeur du titre ; message d'au moins 200 px, séparateur du graphe compris ; fenêtre étroite : colonnes rétrécies ensemble, sans défilement horizontal ni perte des largeurs réglées ; saisie en ligne à la largeur réglée des refs. Évolution de S-60, S-61 et S-26 ». Dépend de S-96.
- Critères couverts : `specs/organiser-l-espace.md` CA-13, CA-14, CA-17 (évolutions), CA-19, CA-20, CA-21, CA-23 (spec validée le 30/11/2026)
- Jobs servis : J-1, J-16
- Revue renforcée : non

## Objectif
Régler la largeur des colonnes refs, auteur, date et SHA en glissant le bord droit de leur en-tête (mémorisée globalement, double-clic = défaut), avec un message jamais sous 200 px et des colonnes qui rétrécissent ensemble en fenêtre étroite.

## Critères d'acceptation
- **organiser-l-espace CA-13** (modifié le 30/11/2026) : Étant donné le séparateur entre graphe et message, quand je le glisse, alors la largeur du graphe suit sans descendre sous 64 px, l'en-tête « Graph » restant entier et hors de « Commit message », et sans réduire la colonne du message sous 200 px ; elle est gardée à la fermeture d'Octogit pour ce dépôt seulement ; quand je double-clique dessus, alors elle revient au défaut, recalculé sur les lanes présentes (CA-11).
- **organiser-l-espace CA-14** (modifié le 30/11/2026) : Étant donné la colonne des refs à sa largeur par défaut et une ref `feature/very-long-branch-name-for-sso`, alors la colonne mesure 180 px et la `RefLabel` affiche le nom tronqué en fin, terminé par « … ».
- **organiser-l-espace CA-17** (modifié le 30/11/2026) : Étant donné la saisie en ligne d'un nom (création ou Rename de branche, Create tag), quand je tape un nom plus long que la colonne des refs, alors le champ s'élargit par-dessus le graphe et montre le nom entier, et la colonne des refs garde sa largeur (180 px par défaut, ou celle réglée par CA-19).
- **organiser-l-espace CA-19** (ajouté le 30/11/2026) : Étant donné les colonnes refs, auteur, date et SHA, quand je glisse le bord droit de l'en-tête de l'une d'elles, alors sa largeur suit le glisser, la colonne du message prend la place restante, et les autres colonnes et la largeur du graphe ne changent pas ; quand je ferme puis rouvre Octogit, ou ouvre un autre dépôt, alors cette colonne garde la largeur réglée, alors que la largeur du graphe reste propre à chaque dépôt (CA-13).
- **organiser-l-espace CA-20** (ajouté le 30/11/2026) : Étant donné la colonne des refs réglée à 260 px, quand je double-clique sur le bord droit de son en-tête, alors elle revient à 180 px ; étant donné la colonne auteur, date ou SHA réglée, quand je double-clique sur le bord droit de son en-tête, alors elle revient à sa largeur par défaut.
- **organiser-l-espace CA-21** (ajouté le 30/11/2026) : Étant donné une colonne refs, auteur, date ou SHA, quand je glisse le bord droit de son en-tête vers la gauche, alors elle ne descend pas sous la largeur de son titre, affiché entier ; quand je le glisse vers la droite, alors elle s'arrête au moment où la colonne du message atteint 200 px.
- **organiser-l-espace CA-23** (ajouté le 30/11/2026) : Étant donné des colonnes refs, auteur, date et SHA réglées, quand je rétrécis la fenêtre jusqu'à ce que le message atteigne 200 px, alors la colonne du message reste à 200 px et ces quatre colonnes rétrécissent ensemble, aucune sous la largeur de son titre, sans barre de défilement horizontal ; quand je rélargis la fenêtre, ou ferme puis rouvre Octogit, alors elles retrouvent leurs largeurs réglées, que ce rétrécissement n'a pas modifiées.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; aussi régénéré par `pnpm tauri dev`)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs) ; aucune couleur nouvelle attendue
- Conventions : CSS natif, sans framework ; styles propres au composant Svelte ; focus visible ; composants Svelte au nom exact de `ux.md` ; `snake_case` en Rust, `camelCase` en TypeScript ; crate `store` pour la persistance, crate `app` (`src-tauri`) pour les commandes seulement, sans logique ; préférence = aide, un échec d'écriture est ignoré ; graphe en liste virtualisée HTML (10 000 lignes en moins de 3 s, 60 images/s) ; aucune dépendance ajoutée ; noms d'interface en anglais.

## Contexte technique
- Specs et direction : `specs/organiser-l-espace.md` (CA-11, CA-13, CA-14, CA-17, CA-19 à CA-21, CA-23) ; `ux/ecrans/history.md`, ligne `CommitGraph` (colonnes redimensionnables du 30/11/2026, message d'au moins 200 px, colonnes refs 180 px, auteur, date, SHA) ; `ux.md`, « Direction visuelle ». Pas de maquette propre à cette story.
- Persistance globale (`stack.md`, révision du 01/12/2026 : largeurs des colonnes dans les préférences globales) :
  - `crates/store/src/lib.rs` : `PreferencesFile` (l. 29-56, champs `#[serde(default)]`, `skip_serializing_if` pour un champ optionnel), `PREFERENCES_VERSION` (l. 15, aujourd'hui 6), `read_preferences` (accepte les versions 1 à courante, l. 343), `write_preferences` (l. 348), modèle `hidden_columns` / `set_hidden_columns` (l. 355-364). Ajouter un champ des largeurs réglées (ex. `column_widths: BTreeMap<String, u32>`, clés `refs`, `author`, `date`, `sha`, absent = défaut) en version 7 ; les versions 1 à 6 se lisent sans migration destructive et les autres champs sont conservés à l'écriture. Mettre à jour les tests qui comparent `json["version"]` à `PREFERENCES_VERSION` et ajouter un exemple dans `crates/store/tests-data/` si les versions y sont versionnées.
  - `src-tauri/src/preferences.rs` : `Column` (`Author`, `Date`, `Sha`), `hidden_columns` / `set_hidden_columns` (l. 29-45) ; ajouter la colonne des refs au type des colonnes réglables (type distinct de `Column`, qui sert au masquage : les refs ne se masquent pas) et deux fonctions de lecture / écriture ; ignorer un nom inconnu du fichier.
  - `src-tauri/src/commands.rs` (l. 324-331 modèle) et `src-tauri/src/lib.rs` (l. 93-94, enregistrement) : deux commandes (ex. `get_column_widths`, `set_column_widths`) ; pont e2e `src-tauri/examples/octogit-bridge.rs` (l. 566-573, modèle) : ajouter les deux cas ; `src/lib/bindings.ts` régénéré par `pnpm gen:bindings`.
  - `src/App.svelte` : `hiddenColumns` (l. 75), lecture au démarrage (l. 1990), `hideColumns` (l. 2141), passage à `History` (l. 2439-2456) ; sur le même modèle, lire les largeurs au démarrage, les écrire à la fin d'un geste, et les passer à `History` puis `CommitGraph`. Les tests `App*.test.ts` qui simulent `getHiddenColumns: []` (`App.test.ts` l. 11, `App.busy.test.ts`, `App.identity.test.ts`, `App.rebase.test.ts`) doivent simuler la nouvelle commande.
  - `src/lib/screens/History.svelte` (gros fichier : `git grep -n`, lecture par zones) : props `hiddenColumns` (l. 46, 251), `onhidecolumns` (l. 63, 266), transmission à `CommitGraph` (l. 953-959) ; ajouter les props de largeurs et de rappel.
  - Le fichier `preferences.json` est sous `OCTOGIT_DATA_DIR` ; `e2e/helpers.ts` (l. 559-573) a déjà des aides pour `repositories.json` (`graph_widths`) : en ajouter pour lire et écrire les largeurs de colonnes dans `preferences.json` si les e2e en ont besoin (fermer puis rouvrir Octogit).
- `src/lib/components/CommitGraph.svelte` (gros fichier : `git grep -n`, lecture par zones) :
  - Constantes figées aujourd'hui : `WIDTHS` (l. 99 : auteur 160 px, date 110 px, SHA 76 px, défauts à garder) et `REFS_WIDTH = "180px"` (l. 101), utilisée par `template` (l. 287-294, grille `--columns` : refs, graphe, `minmax(0, 1fr)`, colonnes visibles), par la couche `.wip-link-layer` (l. 613) et par le séparateur du graphe (`left: calc({REFS_WIDTH} + {graphWidth}px - 3px)`, l. 640). Remplacer par des largeurs réglables ; toutes ces positions doivent suivre la largeur réglée des refs.
  - En-tête `.head` (l. 393-408, `<span>` par colonne : « Branch / Tag », « Graph », « Commit message », puis auteur, date, SHA visibles ; `padding-left: 10px`, majuscules 12 px, `position: sticky`) : donner un repère de glisser sur le bord droit de chaque en-tête réglable (refs, auteur, date, SHA). Suivre le patron du séparateur du graphe (l. 630-647 : `role="separator"`, `aria-valuemin` / `max` / `now`, `tabindex`, pointeur capturé, `startDrag` / `moveDrag` / `endDrag`, `ondblclick`, flèches au clavier, `clampGraphWidth`) ; écriture à la fin du geste seulement (comme `endDrag`, l. 242-249), jamais à chaque mouvement.
  - Minimum d'une colonne : la largeur de son titre affiché entier (« Branch / Tag », « Author », « Date », « SHA », avec le `padding-left` de 10 px), mesurée sur l'en-tête rendu (sous jsdom, aucune mesure : prévoir une valeur de repli testable). Maximum : la colonne du message reste à 200 px au moins, **séparateur du graphe compris** (CA-13 et CA-21) : le glisser du séparateur du graphe (`clampGraphWidth`, `src/lib/graphWidth.ts`) doit lui aussi laisser 200 px au message ; ajouter la borne dans `graphWidth.ts` sans changer `MIN_GRAPH_WIDTH` (64) ni le défaut figé (`frozen`, l. 205-216).
  - Fenêtre étroite (CA-23) : le message reste à 200 px et refs, auteur, date et SHA rétrécissent ensemble (proportionnellement, aucune sous son minimum), sans barre de défilement horizontal ; les largeurs réglées stockées ne changent pas (seul l'affichage est contraint, recalculé quand la zone `zone`, l. 186-197, change : elle est déjà mesurée par `ResizeObserver`) ; élargir la fenêtre ou rouvrir Octogit restitue les largeurs réglées. À 1280 px de fenêtre (minimum), le calcul doit tenir avec le panneau de droite à 340 px et `BranchSidebar` ouverte.
  - Colonne masquée (menu du clic droit sur l'en-tête, `toggle` l. 338-344) : elle garde sa largeur réglée à la réaffichage ; une colonne masquée ne compte pas dans le calcul du message.
  - Saisie en ligne (CA-17) : `inline` (l. 33, 52, 455-456 : `RefLabel` en variante `synced` avec `input`) s'élargit par-dessus le graphe et montre le nom entier : la colonne des refs garde la largeur réglée, quelle qu'elle soit (`src/lib/components/RefLabel.svelte`, styles du champ, à lire seulement pour repérer ce qui suppose 180 px).
  - Nom tronqué en fin dans la colonne des refs (CA-14) : à 180 px par défaut, inchangé ; `needsFloating` (l. 277-280) compare `scrollWidth` et `clientWidth`, donc suit la largeur réglée.
  - Les `.row` partagent la grille de `--columns` (subgrid, l. 871) : ligne WIP, lignes de commit et en-tête restent alignés.
- S-94, S-95 et S-96 modifient le même fichier (bande de ligne et survol, lane du WIP et projection des lanes, désélection et panneau masqué qui élargit la zone du graphe) : partir du code tel qu'ils l'ont laissé ; à la désélection, le message prend la place libérée, les largeurs réglées ne changent pas.
- Tests existants à lire et adapter : `src/lib/graphWidth.test.ts`, `src/lib/components/CommitGraph.test.ts` (rendus à `hiddenColumns` fixé, l. 14-69), `src/lib/screens/History.test.ts` (props, l. 122-125), `e2e/graph-width.spec.ts` (CA-13), `e2e/refs-column.spec.ts` (CA-14, CA-17), `e2e/refs.spec.ts`, `e2e/branch.spec.ts` ou la spec de création de branche (saisie en ligne, S-26), `e2e/graph.spec.ts` (performance, reste verte), `crates/store/src/lib.rs` (tests de `PREFERENCES_VERSION`, l. 646-925), `src-tauri/src/preferences.rs` (tests, l. 203-266). Tout test qui suppose la colonne des refs figée à 180 px ou le message sans plancher doit être adapté sans changer son objet.

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair : en-tête avec le repère de glisser sur le bord droit de Branch / Tag, Author, Date et SHA (visible et utilisable à la souris et au clavier, focus visible) ; chaque colonne glissée vers la droite (le message s'arrête à 200 px) et vers la gauche (titre entier) ; double-clic sur chaque bord (refs : 260 px puis 180 px ; autres : défaut) ; colonne masquée puis réaffichée à sa largeur réglée ; saisie en ligne d'un nom long (création de branche) avec la colonne des refs réglée plus large et plus étroite ; fenêtre rétrécie jusqu'au plancher du message puis rélargie ; Octogit fermé puis rouvert, et autre dépôt ouvert (largeurs conservées, largeur du graphe propre au dépôt) ; panneau de droite affiché puis masqué (S-96) ; ligne WIP, ligne sélectionnée et bande alignées sur les colonnes.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] organiser-l-espace CA-13 → unitaire `graphWidth.test.ts` et `CommitGraph.test.ts` : le glisser et les flèches du séparateur ne laissent pas le message sous 200 px ni le graphe sous 64 px ; double-clic : défaut recalculé ; e2e `graph-width.spec.ts` : la largeur du graphe glissée au maximum laisse 200 px au message, gardée par dépôt après fermeture et réouverture
- [ ] organiser-l-espace CA-14 → e2e `refs-column.spec.ts` : colonne des refs à 180 px par défaut, nom `feature/very-long-branch-name-for-sso` tronqué en fin avec « … »
- [ ] organiser-l-espace CA-17 → e2e `refs-column.spec.ts` ou spec de création de branche : colonne des refs réglée à 260 px puis 180 px, nom saisi plus long : le champ s'élargit par-dessus le graphe, nom entier visible, largeur de la colonne inchangée
- [ ] organiser-l-espace CA-19 → unitaire `CommitGraph.test.ts` (glisser d'un en-tête : largeur suivie, autres colonnes et graphe inchangés, rappel unique à la fin du geste) ; Rust `pnpm test:rs -p octogit-store` (largeurs écrites puis relues par un nouveau `Store`, version 7, autres champs conservés, version 6 lue sans perte) et `src-tauri` (`preferences.rs`, nom inconnu ignoré) ; e2e : réglage, fermeture et réouverture d'Octogit, ouverture d'un autre dépôt, mêmes largeurs de colonnes, largeur du graphe propre à chaque dépôt
- [ ] organiser-l-espace CA-20 → unitaire et e2e : refs réglée à 260 px, double-clic sur le bord droit de son en-tête : 180 px ; auteur, date, SHA réglées, double-clic : 160 px, 110 px, 76 px ; la largeur mémorisée est effacée (ou remise au défaut)
- [ ] organiser-l-espace CA-21 → unitaire `CommitGraph.test.ts` (bornes, repli sans mesure sous jsdom) ; e2e : glisser vers la gauche, la colonne s'arrête à la largeur de son titre entier ; vers la droite, le message s'arrête à 200 px
- [ ] organiser-l-espace CA-23 → e2e `graph-width.spec.ts` ou nouvelle spec : colonnes réglées larges, fenêtre rétrécie jusqu'au plancher, message à 200 px, les quatre colonnes plus étroites, aucune sous son titre, aucun défilement horizontal (`scrollWidth` de la zone du graphe) ; fenêtre rélargie : largeurs réglées retrouvées ; fermeture et réouverture : `preferences.json` n'a pas été réécrit par le rétrécissement ; aux trois tailles d'écran

## Hors périmètre
- Bande, survol et rappel de branche (S-94), lane du WIP et lanes décalées (S-95), désélection (S-96), description bornée (S-98), couleurs du rebase interactif (S-99), clic droit sans menu natif (S-100).
- La largeur du panneau de droite (fixe, aucun réglage), le réglage de la colonne « Commit message » elle-même (elle prend la place restante), le glisser des colonnes dans un autre ordre, l'affichage ou le masquage de « Branch / Tag » et « Graph ».
- La logique du défaut du graphe (`defaultGraphWidth`, `frozen`, 40 % de la zone, 64 px minimum) et sa mémorisation par dépôt (`graph_widths` de `repositories.json`).
- Une dépendance, `ux.md`, `stack.md`, `ux/`, specs, nouvelles couleurs.

## Documentation à mettre à jour
- `README.md`, ligne 56 (colonnes auteur, date, SHA et `preferences.json`) : ajouter le réglage des largeurs des colonnes refs, auteur, date et SHA par le bord droit de l'en-tête (double-clic : défaut ; minimum : le titre entier ; message d'au moins 200 px, séparateur du graphe compris ; fenêtre étroite : colonnes rétrécies ensemble sans défilement horizontal), la mémorisation globale dans `preferences.json` (nom du nouveau champ, `version` 7, absent : largeurs par défaut) ; mettre à jour les lignes 58, 66, 76 et 88 si elles décrivent la colonne des refs comme fixe à 180 px (« 180 px par défaut, ou celle réglée »), et la ligne 67 (plancher du graphe) si le plancher du message y change la lecture.
- Rattrapage : à vérifier pendant l'écriture, la ligne 33 du README cite `repositories.json` « version 6 » et la ligne 65 « version 4 » : confirmer chacune contre `crates/store/src/lib.rs` et corriger si l'une est en retard. `.env.example` : aucune (variables inchangées).

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-97
- Branche : story/S-97, base : main (9a95e1a)
- Fichier d'environnement local : .env.local (créneau 1 : OCTOGIT_PORT=1421, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-97/.dev-data/slot-1)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/graph-width.spec.ts`, `e2e/refs-column.spec.ts`, `e2e/refs.spec.ts`, `e2e/graph.spec.ts`, la spec de création de branche, et chaque spec nouvelle ou adaptée)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé (38 fichiers ; tests, lint, build, e2e liés verts ; README rattrapé : ligne 68 « version 4 » corrigée en 6, ligne 33 déjà juste). Écart métier en attente de l'humain avant revue : à 1280 px (panneau de droite 340 px + BranchSidebar), CA-23 appliqué aux colonnes par défaut, la colonne des refs mesure ~151-157 px au lieu de 180 (CA-14). Tests « rouge non constaté » : `src-tauri` CA-19 et e2e nouveaux. | question |

| 2 | dev | terminé : `RefLabel.svelte` `.message` suit la colonne des refs via `--refs-width` (`max-width: calc(var(--refs-width, 180px) - 16px)`), 3 fichiers ; tests, lint, build, e2e liés (40) verts. Test CA-17 unitaire : rouge non constaté. | terminé |
| 2 | reviewer | revue 1 (`stories/S-97-revue-1.md`) : tous les critères couverts, aucun bloquant ni mineur ; un point « pour information » (captures non vues, coup d'oeil humain sur le repère de glisser). | validé |
| 3 | run de fin | `pnpm e2e` complet lancé en arrière-plan (audit des dépendances non lancé : `pnpm-lock.yaml` et `Cargo.lock` inchangés) : résultat : 785 passés (17,4 min), aucun échec. | vert |

## Décisions de l'humain

### Question 1 (avant la revue 1) : CA-14 contre CA-23 à 1280 px
Réponse a (décision de l'humain, 01/12/2026) : garder le comportement de `dev`. CA-23 prime sur CA-14 à 1280 px ; CA-14 reste vérifié à 1500 et 1920 px, et à 1280 px le test exige « moins de 180 px, message à 200 px ». La spec `organiser-l-espace.md` devra préciser que CA-14 vaut pour une zone assez large (`/ksm:spec`, à signaler au bilan). `RefLabel.svelte` : `max-width: 164px` à traiter au passage suivant.

### Après la revue 1
- Point « pour information » du reviewer (captures non vues, coup d'oeil humain sur le repère de glisser) : pris en compte (pour information) ; reporté dans `notes-production.md`.
