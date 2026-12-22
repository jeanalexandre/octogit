# Story S-120 : Nom des branches distantes sans « origin/ »

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-120-nom-des-distantes-sans-origin.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-120 (tranche valeur 33), dépend de S-118
- Critères couverts : `specs/explorer-l-historique.md` CA-3, CA-8, CA-51 (évolutions du 22/12/2026)
- Jobs servis : J-1, J-5
- Revue renforcée : non

## Objectif
Afficher une `RefLabel` distante seule de `origin` sans le préfixe « origin/ » (icône de branche distante avant le nom ; autre remote : préfixe gardé), et le rappel de branche sans « origin/ », précédé des icônes de la `RefLabel` de la branche.

## Critères d'acceptation
- **explorer-l-historique CA-3** (modifié le 22/12/2026) : Étant donné une branche `feature/graph` poussée sur `origin` par un autre clone après le dernier fetch, sans branche locale de ce nom, quand j'ouvre le dépôt, alors un fetch part sans geste de ma part et la branche apparaît dans le graphe avec une `RefLabel` de la variante distante seule (CA-8), dont le texte est « feature/graph » et non « origin/feature/graph ».
- **explorer-l-historique CA-8** (modifié le 22/12/2026) : Étant donné une `RefLabel`, alors sa variante suit son état : pleine si synchronisée, pleine avec anneau si en avance, tag pour un tag ; distante seule (branche distante sans branche locale sur ce commit) : contour plein, sans aucun pointillé, de la couleur de sa lane à 50 % d'opacité, sans remplissage, nom en couleur `muted` avec un contraste d'au moins 4,5:1 sur son fond, précédé de l'icône de branche distante. Le texte d'une étiquette distante seule de `origin` est le nom de la branche sans le préfixe « origin/ » : « feature/graph », jamais « origin/feature/graph » ; celui d'une étiquette distante seule d'un autre remote garde son préfixe : « upstream/feature/graph ». Toute autre étiquette porte le nom de la ref en texte. Étant donné le thème effectif sombre et Halo coché, alors une `RefLabel` distante seule ne porte aucune lueur.
- **explorer-l-historique CA-51** (modifié le 22/12/2026) : Étant donné `feature/graph` sur le commit 9e1b7c4 et son premier parent b8e2d93 sans aucune `RefLabel`, quand je survole la ligne de b8e2d93, ou qu'elle reçoit le focus clavier, alors la colonne des refs de cette ligne affiche une étiquette « feature/graph » sans remplissage, au contour plein de la couleur de sa lane à 25 % d'opacité (moitié de celle d'une `RefLabel` distante seule, CA-8), au nom en couleur `muted` avec un contraste d'au moins 4,5:1 sur son fond, tronquée comme une `RefLabel`, précédée des mêmes icônes que la `RefLabel` de `feature/graph` : icône de branche locale si seule la branche locale existe ; icône de branche distante si seule `origin/feature/graph` existe ; les deux si la branche locale et `origin/feature/graph` existent toutes deux. Le texte de l'étiquette ne porte jamais le préfixe « origin/ » : avec `origin/feature/graph` seule sur 9e1b7c4, sans branche locale, l'étiquette affiche « feature/graph » et non « origin/feature/graph ». Avec le thème effectif sombre et Halo coché, elle ne porte aucune lueur ; un double-clic sur cette étiquette ne fait aucun checkout et un clic droit dessus n'ouvre aucun menu de branche ; quand la ligne n'est plus survolée ni focalisée, l'étiquette disparaît. Étant donné une ligne qui porte une `RefLabel`, ou dont aucune branche n'est atteinte en remontant les premiers parents, alors aucune étiquette translucide n'apparaît.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test et dépôts d'exemple) ; à couper après usage
- Fichiers générés : aucun touché (`src/lib/bindings.ts` par `pnpm gen:bindings`, non concerné)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres au composant Svelte, couleurs par les tokens ; texte ≥ 12 px, WCAG AA (4,5:1) dans les deux thèmes ; noms d'interface en anglais ; Conventional Commits en anglais ; entrée de changelog en français sous « Unreleased » de `CHANGELOG.md` (la story change ce que voit l'utilisateur)

## Contexte technique
- Le nom complet de la ref (`origin/feature/graph`) reste la valeur de `name` pour les gestes (`onclick`, `ondblclick`, `oncontextmenu` rappellent le nom complet), pour `title` et pour le nom accessible du groupe (`aria-label="Refs: …"` de `CommitGraph.svelte`). Seul le texte affiché change : `e2e/reset.spec.ts` ligne ~244 sélectionne `[data-ref][title='origin/develop']` et doit continuer à passer. Le calcul du texte affiché (retrait du premier segment « origin/ » seulement ; `upstream/…` et autres remotes inchangés) tient dans une fonction pure, testée seule, par exemple dans `src/lib/refLabels.ts`.
- `src/lib/components/RefLabel.svelte` : `<span class="name">{name}</span>` (lignes ~129-150) à remplacer par le texte affiché. Les icônes sont aujourd'hui après le nom ; pour la variante `remote` et pour le rappel, l'icône de branche distante (nuage, `data-icon="remote"`) passe avant le nom. Les autres variantes gardent leur ordre. Le rappel (`recall`, aujourd'hui sans icône) reçoit les icônes de la `RefLabel` de la branche : ordinateur (cible pour la courante) si locale, nuage si distante ou publiée ; il reste sans geste. Garder `data-ref-recall`, `title`, la troncature en fin par « … ». Mettre à jour le commentaire d'en-tête (« nom seul… aucune icône » du rappel, ligne ~31-33). Les styles `.remote` et `.recall` (contours 50 % et 25 %, `muted`, sans lueur) viennent de S-118 : ne pas les changer.
- `src/lib/laneBranch.ts` : `laneBranch` renvoie aujourd'hui le seul nom (`branchLabel` : locale prioritaire, sinon distante seule). Il doit aussi fournir ce qu'il faut aux icônes du rappel (locale, distante, les deux : `RefLabelData.variant`, `published`, `current` de `src/lib/refLabels.ts`). Une locale et sa distante au même commit forment une seule étiquette, `published` vrai, donc deux icônes. Le calcul de la lane et des arêtes ne change pas.
- `src/lib/components/CommitGraph.svelte` : `recallFor` (ligne ~232) renvoie la chaîne passée à `<RefLabel … recall />` (ligne ~757) ; adapter à la nouvelle forme du retour de `laneBranch`. Étiquette prioritaire (~725), flottante (~740) et « +n » : passent par le même `RefLabel`, donc le texte affiché suit sans autre code (variantes flottante et tronquée comprises).
- Tests existants à mettre à jour (texte « origin/… » attendu sur l'étiquette) : `e2e/fetch.spec.ts` (`labelOf` par `hasText` exact, lignes 31, 47-51, 77-80), `e2e/sync.spec.ts` (`labelOf`, lignes 46-58), `e2e/refs.spec.ts` (lignes 57-58, `toHaveText(["origin/develop"])`, `["origin/spike/gix"]`), `e2e/refs-column.spec.ts` (rappel, lignes ~257-349 ; CA-15 ligne 64-84), `src/lib/components/RefLabel.test.ts` (ligne ~272, `origin/feature/profiles`), `src/lib/components/CommitGraph.test.ts` (bloc « branch recall », ligne ~632), `src/lib/laneBranch.test.ts`. Chercher par `git grep -n "origin/" -- e2e src` les autres attentes sur le texte d'une étiquette du graphe (pas celles de `BranchSidebar`, de menus, de dialogues ni de commandes git). `e2e/wip-node.spec.ts` ligne ~283 : vérifier. `e2e/contrast.spec.ts` (lignes 122-123 et ~222) : contraste inchangé, doit rester vert.
- Fixtures : `refs` (`origin/develop`, `origin/spike/gix`), `recall`, et `fixtures/sidebar.sh` (remotes `upstream` et `backup`, par `e2e/helpers.ts`) pour l'étiquette d'un autre remote qui garde son préfixe ; si aucun dépôt d'exemple n'affiche une distante seule d'un autre remote dans le graphe, le test unitaire de la fonction pure et de `RefLabel` suffit pour ce cas, sinon compléter une fixture existante sans en casser les attentes.
- Écrans et composants de `ux.md` : `RefLabel` et `CommitGraph` de `History` (`ux/ecrans/history.md`, maquette `ux/maquettes/history.html`), section « Direction visuelle » de `ux.md`, `ux/tokens.md` (`--lane-n`, `--muted`).
- `stack.md`, « Interface » : lueur Halo en CSS natif ; l'absence de lueur se teste par style calculé (`box-shadow: none`, thème sombre, Halo coché).

## Interface à vérifier
- **Écrans et états** : `History` : `RefLabel` distante seule (ligne `origin/…` sans locale, y compris `origin/fresh` après le fetch d'ouverture ; icône nuage avant le nom), variante flottante au survol, « +n », étiquette tronquée dans une colonne étroite ; rappel de branche au survol et au focus clavier, pour une locale seule, une distante seule et une locale avec sa distante (icônes) ; thèmes clair et sombre, Halo coché (sombre) et décoché
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (fenêtre minimale)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web`)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-3 → `e2e/fetch.spec.ts` : après le fetch d'ouverture, l'étiquette de `origin/fresh` a le texte « fresh » et la variante `remote`, jamais « origin/fresh » ; son `title` reste `origin/fresh`
- [ ] explorer-l-historique CA-8 → `src/lib/components/RefLabel.test.ts` : une distante seule de `origin` affiche « feature/profiles » avec l'icône nuage avant le nom ; `upstream/feature/graph` garde son préfixe ; `ondblclick` et `oncontextmenu` rappellent le nom complet
- [ ] explorer-l-historique CA-8 → test unitaire de la fonction pure du texte affiché (`origin/a/b` → `a/b`, `upstream/a` inchangé, nom sans remote inchangé) ; `e2e/refs.spec.ts` : `origin/develop` et `origin/spike/gix` affichés « develop » et « spike/gix », flottante et tronquée comprises
- [ ] explorer-l-historique CA-51 → `src/lib/laneBranch.test.ts` et `src/lib/components/CommitGraph.test.ts` : le rappel d'une distante seule d'`origin` affiche « feature/graph », porte l'icône nuage seule ; celui d'une locale seule l'icône ordinateur seule ; celui d'une locale avec sa distante au même commit les deux
- [ ] explorer-l-historique CA-51 → `e2e/refs-column.spec.ts` : le rappel affiche le texte sans « origin/ » et ses icônes, reste sans lueur en sombre Halo coché, sans checkout au double-clic ni menu au clic droit ; contour 25 % inchangé

## Hors périmètre
- Gestes, `title`, nom accessible, calcul du rappel (lane et arêtes), ordre de priorité des étiquettes, styles de S-118 (contours, `muted`, lueur).
- `BranchSidebar`, `RefContextMenu`, dialogues, `CommitDetail`, sélecteur de branches, messages d'erreur : ils gardent « origin/… ».
- Autres variantes (synchronisée, en avance, tag, stash) : texte et ordre des icônes inchangés.
- `ux.md`, `ux/`, `stack.md`, specs : déjà amendés ; ne pas les éditer.
- Aucun changement Rust, contrat ou dépendance.

## Documentation à mettre à jour
- `docs/features/history-graph.md` : ligne 26 (étiquette distante seule : nom sans « origin/ », icône nuage avant le nom, autre remote avec préfixe) ; ligne 15 (rappel : sans « origin/ », icônes de la `RefLabel` de la branche) ; lignes 39 et 76 si elles décrivent le texte ou l'ordre des icônes.
- `docs/features/appearance-and-keyboard.md` : ligne 12 uniquement si elle décrit le texte de l'étiquette distante.
- `CHANGELOG.md` : entrée en français sous « Unreleased » (noms des branches distantes sans « origin/ » dans le graphe et le rappel).
- README et `.env.example` : à jour, aucun rattrapage ; rien à changer.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/fetch.spec.ts`, `pnpm e2e e2e/sync.spec.ts`, `pnpm e2e e2e/refs.spec.ts`, `pnpm e2e e2e/refs-column.spec.ts`, `pnpm e2e e2e/contrast.spec.ts`, `pnpm e2e e2e/reset.spec.ts`, `pnpm e2e e2e/wip-node.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `63fce68`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : tests, lint, build, 7 e2e liés verts (154) ; rouge non constaté | — |
| 1 | reviewer | validé, 1 mineur (e2e du rappel limité à la locale seule) | validé |
| fin | story-runner | `pnpm e2e` complet vert (exit 0) ; `pnpm audit:deps` non lancé (lockfiles inchangés) | — |

## Décisions de l'humain

### Après la revue 1
- Mineur « e2e du rappel : distante seule et locale + distante seulement en unitaire » : pris en compte (d'office), non traité. Aucune fixture ne produit ces cas, la fiche admet la couverture unitaire ; ajouter une fixture risquerait de casser d'autres attentes.
