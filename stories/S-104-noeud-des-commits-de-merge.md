# Story S-104 : Nœud des commits de merge, disque plein de 12 px

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-104-noeud-des-commits-de-merge.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-104 (tranche valeur 25) : évolution de S-4 et S-63. Dépend de S-101.
- Critères couverts : `specs/explorer-l-historique.md` CA-55 ; CA-12, CA-30 (évolutions) (spec validée le 08/12/2026)
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Un commit de merge s'affiche comme un disque plein de 12 px sans initiales, de la couleur de la lane du premier parent, rejoint par l'arête oblique du second parent : `CommitView` gagne le champ `merge` (calculé dans `app`), et `CommitGraph.svelte` / `CommitNode.svelte` choisissent le point d'après ce champ seul.

## Critères d'acceptation
- **explorer-l-historique CA-55** (ajouté le 08/12/2026) : Étant donné un commit de merge M d'auteur « Jean-Alexandre Gautreau », de premier parent sur la lane de `feature/profiles` et de second parent sur la lane de `feature/graph`, quand `History` s'affiche, alors le nœud de M est un disque plein de 12 px de diamètre, de la couleur de la lane de `feature/profiles`, sans initiales ni aucun texte, et la lane de `feature/graph` le rejoint par une arête oblique de la couleur de `feature/graph` ; sur le même graphe, le nœud d'un commit à un seul parent reste un cercle de 24 px aux initiales (CA-12) ; la colonne Auteur de la ligne de M affiche « Jean-Alexandre Gautreau ». Étant donné M marqué fautif (J-13, `specs/proteger-l-identite.md` CA-23), alors la marque « ✕ author » ou « ✕ committer » s'affiche à côté du point, dans la colonne du graphe, comme pour un commit à un seul parent. Étant donné le thème effectif sombre et Halo coché, alors le point porte la lueur de tout nœud (CA-41) ; Halo décoché ou thème effectif clair, il n'en porte aucune.
- **explorer-l-historique CA-12** (modifié le 08/12/2026) : Étant donné un commit d'auteur « Jean-Alexandre Gautreau » qui a un seul parent ou aucun (ni un merge) et dont la ligne n'est pas un stash, alors son nœud affiche des initiales cerclées de la couleur de sa branche et aucune image d'avatar n'est chargée.
- **explorer-l-historique CA-30** (modifié le 08/12/2026) : Étant donné un dépôt avec un stash, quand `History` s'affiche, alors le nœud de la ligne du stash est un carré de 24 px aux coins arrondis de 5 px, au contour plein (pas en pointillés) de la couleur de sa lane, avec une icône d'archive au centre et sans initiales ; sur le même graphe, le nœud d'un commit qui n'est ni un stash ni un merge reste un cercle aux initiales (CA-12).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (le champ `merge` change `CommitView`), jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : CSS natif, sans framework ; styles propres au composant Svelte ; couleurs par les tokens existants, aucune couleur nouvelle ; texte ≥ 12 px ; focus visible ; jamais d'information portée par la couleur seule ; 3:1 pour lanes et nœuds ; aucune dépendance ajoutée ; composants Svelte au nom exact de `ux.md` ; graphe en liste virtualisée HTML, lanes en SVG par ligne, aucun calcul coûteux par ligne affichée (10 000 lignes en moins de 3 s, défilement à 60 images/s) ; `snake_case` en Rust, `camelCase` en TypeScript ; noms d'interface en anglais ; contrat Rust / TypeScript généré par `tauri-specta` (le code Rust est la source de vérité) ; `merge` : booléen de `CommitView`, vrai quand `CommitInfo.parents` compte au moins deux identifiants, calculé dans `app` (`stack.md`, « Rendu du graphe ») ; `CommitGraph.svelte` choisit le point d'après ce champ seul, sans lire la forme des `edges` ; un test Rust couvre le champ (merge, commit simple, commit racine, stash), un test d'interface couvre le rendu du point ; commandes de qualité lancées telles quelles, sans `| tail`, `| grep` ni `2>&1`

## Contexte technique
- Specs et direction : `specs/explorer-l-historique.md` (CA-55, CA-12, CA-30, CA-41) ; `ux/ecrans/history.md`, composant `CommitGraph` / `CommitNode` / `RefLabel`, état « merge » ; `ux.md`, « Direction visuelle », puce « Nœuds du graphe » ; `stack.md`, « Interface › Rendu du graphe ». Maquette : `ux/maquettes/history.html`, section 11 (nœud d'un commit de merge).
- Dépend de S-101 (`stories/S-101-wip-sur-la-lane-de-la-courante.md`, livrée) : mise en page des lanes et nœuds de `CommitGraph.svelte` refaits ; lanes et arêtes en `x(lane)` d'origine.
- Rust, `src-tauri/src/launch.rs` : `pub struct CommitView` (l. ~21-35, ajouter `pub merge: bool`, avec commentaire de doc) ; `commit_views(commits, wip_head)` (l. ~161-) construit `CommitView` depuis `octogit_git::CommitInfo` : y renseigner `merge: c.parents.len() >= 2` avant que `c` soit consommé (`c.id` déplacé en premier dans le littéral). `CommitInfo.parents` existe déjà (`crates/git/src/lib.rs` l. 89-97). Le crate `git` ne change pas. Seul constructeur de `CommitView` en Rust : `commit_views` ; les autres `*CommitView` (`PushCommitView`, `LocalCommitView`, `RebaseCommitView`, `LostCommitView`…) ne sont pas concernés.
- Cas du stash : en Git, le commit d'un stash a plusieurs parents. Le carré du stash l'emporte sur le point de merge (CA-30) : dans `CommitGraph.svelte`, `stash={stashTargets.has(commit.id)}` (l. ~790) reste prioritaire ; le dev règle côté Rust ou côté composant que `merge` d'une ligne de stash ne produise jamais le point, et le test Rust fixe la valeur choisie.
- Interface : `src/lib/components/CommitNode.svelte` (props `author`, `color`, `stash`, `wip`, `fault` ; `.node` 24 px, bordure 2 px, `.node::after` porte la lueur `var(--halo-node)`, `.fault` en coin à `right/bottom: -6px`) : ajouter une prop `merge` : disque plein 12 px (fond `var(--lane)`, sans initiales ni texte, centré sur la même position de nœud que le cercle de 24 px), lueur Halo conservée, marque `✕` positionnée à côté du point. `data-shape` : ajouter une valeur distincte pour le point (ex. `dot`) ; les tests existants lisent `data-shape` (`circle`, `square`). Le point garde un nom accessible lisible sans la couleur (la marque « ✕ author » / « ✕ committer » garde son `role="img"` et son `aria-label`).
- `src/lib/components/CommitGraph.svelte` : `<CommitNode …>` l. ~787-792 : passer `merge={commit.merge}` ; la ligne d'une marque `fault-mark` dans le bouton du résumé (l. ~824) reste. `x(commit.lane) - 12` positionne le slot de 24 px : le point de 12 px doit rester centré sur `x(commit.lane)`. Gros fichier : repérer par `git grep -n "CommitNode\|node-slot\|fault" -- src/lib/components/CommitGraph.svelte`, lire par zones. Aucune lecture des `edges` pour décider du point.
- Types TypeScript : `CommitView` est généré dans `src/lib/bindings.ts` ; tout objet `CommitView` construit à la main dans les tests doit gagner `merge` : `src/lib/components/CommitGraph.test.ts`, `src/lib/screens/History.test.ts`, `src/App.busy.test.ts`, `src/App.rebase.test.ts`, `src/App.identity.test.ts`, `src/lib/laneBranch.test.ts`, `src/lib/search.test.ts` (liste par `git grep -n authorEmail -- src`). Pont de test `src-tauri/examples/octogit-bridge.rs` : expose les vraies commandes, aucun changement attendu.
- Tests existants à lire : `src/lib/components/CommitNode.test.ts` (16 occurrences), `e2e/graph.spec.ts`, `e2e/appearance.spec.ts`, `e2e/fix-commit-identity.spec.ts`, `e2e/push-commits.spec.ts`, `e2e/refs.spec.ts`, `e2e/stash.spec.ts` (`git grep -n "data-shape\|data-node" -- e2e src`).
- Fixtures (`fixtures/lib.sh`, usage `sh <script> <dossier>` via `e2e/helpers.ts`) : `fixtures/branches.sh` (l. 18 : `git merge --no-ff -m "Merge feature/profiles" feature/profiles`, un commit de merge réel) ; `fixtures/rename.sh` (l. 59) et `fixtures/inapplicable.sh` (l. 41) contiennent aussi un merge. Le cas de CA-55 (auteur « Jean-Alexandre Gautreau », seconde lane de `feature/graph`) : réutiliser `branches.sh` si ses commits conviennent, sinon ajouter une fixture et la noter dans le README. Merge fautif (J-13) : lire `e2e/fix-commit-identity.spec.ts` pour le moyen de rendre un commit fautif.

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair (Neon et Kraken) : graphe avec un commit de merge (point plein de 12 px sans initiales, couleur de la lane du premier parent, arête oblique du second parent qui le rejoint, commit à un parent resté en cercle de 24 px aux initiales, colonne Auteur du merge lue) ; merge fautif (« ✕ author » ou « ✕ committer » à côté du point, dans la colonne du graphe) ; ligne de stash (carré inchangé) ; Halo coché (lueur sur le point, thème sombre) et décoché (aucune lueur) ; merge sélectionné (cadre, `CommitDetail` variante merge, CA-25 inchangé) ; point sur la ligne survolée.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-55 → Rust `src-tauri/src/launch.rs` (`pnpm test:rs -p octogit-app` ou le nom du crate `app` ; chercher par `git grep -n "^name" -- src-tauri/Cargo.toml`) : `merge` vrai pour un commit à deux parents, faux pour un commit à un parent, faux pour un commit racine, valeur fixée pour un stash ; unitaire `CommitNode.test.ts` : prop `merge` → disque plein, 12 px, sans texte, couleur de la lane, lueur `--halo-node` présente, `data-shape` du point, marque de faute affichée à côté ; unitaire `CommitGraph.test.ts` : un `CommitView` `merge: true` rend le point, `merge: false` le cercle aux initiales, la décision ne lit pas `edges` (mêmes `edges`, `merge` différent → rendus différents), la colonne Auteur garde le nom ; e2e (`graph.spec.ts` ou nouveau fichier) sur un dépôt avec merge : point de 12 px sans initiales, couleur de la lane du premier parent, cercle de 24 px sur un commit simple, auteur lisible, Halo coché / décoché
- [ ] explorer-l-historique CA-12 → `CommitNode.test.ts` / e2e : un commit à un parent ou racine garde son cercle aux initiales, aucune image d'avatar chargée
- [ ] explorer-l-historique CA-30 → `CommitNode.test.ts` / `e2e/stash.spec.ts` : une ligne de stash reste un carré de 24 px à icône d'archive, jamais le point, même si Git lui donne plusieurs parents

## Hors périmètre
- La mise en page des lanes (`crates/git/src/graph.rs`), les arêtes obliques existantes (le second parent est déjà rejoint par une arête oblique : ne rien changer au tracé), la logique de la marque J-13 (`specs/proteger-l-identite.md`), `CommitDetail` et sa variante merge (CA-25), la bande de ligne, le survol, la lueur Halo (nature et tokens).
- Un champ autre que `merge` dans `CommitView` ; une dépendance ; `ux.md`, `stack.md`, `ux/`, specs, nouvelles couleurs.

## Documentation à mettre à jour
- `README.md`, ligne ~55 (graphe de `History`) : « nœuds en cercle aux initiales de l'auteur (un stash : carré à icône d'archive, sans initiales) » : ajouter qu'un commit de merge est un point plein de 12 px sans initiales, de la couleur de la lane du premier parent ; si une fixture est ajoutée, la décrire dans la section des fixtures.
- Rattrapage : aucun écart constaté de plus ; `.env.example` : aucune (variables inchangées).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/graph.spec.ts`, `e2e/appearance.spec.ts`, `e2e/fix-commit-identity.spec.ts`, `e2e/push-commits.spec.ts`, `e2e/refs.spec.ts`, `e2e/stash.spec.ts`, `e2e/wip-node.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `736bfe0`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé (passage 1) : `merge` dans `CommitView`, point `dot` de 12 px, README ; vérifications vertes, 81 e2e liés | |
| 2 | reviewer | revue 1 (`stories/S-104-revue-1.md`) : 1 mineur (nom accessible du point) | validé |
| 3 | dev | terminé (passage 2) : `aria-label="merge"` sur le point (`role="img"`), test ; vérifications vertes, 81 e2e liés | |
| 4 | reviewer | revue 2 (`stories/S-104-revue-2.md`) : aucun problème, mineur n°1 levé | validé |
| 5 | run de fin | `pnpm e2e` : 780 passés, 17 échecs (timeouts et géométrie, run de 2,8 h) ; les 16 fichiers en échec relancés ensemble : 159 verts. `graph.spec.ts:426` (10 000 commits, perf) vert dans les passages de `dev`. `pnpm audit:deps` non lancé (aucun lockfile modifié) | |

## Décisions de l'humain

### Après la revue 1
- Mineur n°1 (nom accessible du point de merge, `aria-label`) : traiter (d'office), passage 2.

### Après la revue 2
- Aucun retour. Écarts de `dev` consignés pour information : fixture `branches.sh` réutilisée (auteur « Alice Martin », pas « Jean-Alexandre Gautreau »), merge fautif couvert en unitaire seulement, `merge` d'un stash vaut `true` en Rust et le carré l'emporte dans `CommitNode`.
