# Story S-74 : Nœud WIP pointillé relié au dernier commit, `RefLabel` de la courante avec cible

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-74-noeud-wip-pointille.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-74 (tranche valeur 17)
- Critères couverts : `specs/explorer-l-historique.md` CA-39, CA-40
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Le nœud de la ligne WIP devient un cercle vide en pointillé relié au dernier commit de la branche courante par un trait pointillé qui passe devant les autres lanes ; la `RefLabel` locale de la branche courante porte l'icône cible ◎ et son nom en gras.

## Critères d'acceptation
- **explorer-l-historique CA-39** (ajouté le 26/11/2026) : Étant donné une ligne WIP et une autre lane qui passe entre la ligne WIP et le dernier commit de la branche courante, alors le nœud WIP est un cercle vide au contour en pointillés de la couleur de la lane de la courante, sans initiales ; un trait en pointillés de cette couleur le relie au nœud du dernier commit de la courante ; à chaque croisement, ce trait passe devant et l'autre lane s'interrompt. Étant donné un arbre propre, alors ni nœud WIP ni trait ne sont affichés.
- **explorer-l-historique CA-40** (ajouté le 26/11/2026) : Étant donné `feature/profiles` courante et `origin/feature/profiles` sur le même commit, alors la `RefLabel` locale de `feature/profiles` porte l'icône cible ◎ à la place de l'icône de branche locale et son nom en gras ; une autre branche locale garde l'icône de branche locale et un nom non gras ; l'étiquette `origin/feature/profiles` et l'entrée de `feature/profiles` dans `BranchSidebar` sont identiques à celles d'une branche non courante.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test, dépôts d'exemple)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; sans doute inutile ici)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`)
- Conventions : composants Svelte en `PascalCase` au nom de `ux.md` dans `src/lib/components/` ; CSS natif, couleurs par tokens seulement ; graphe en liste virtualisée HTML, tronçon de lanes en SVG par ligne ; icônes Lucide (paquet Svelte `@lucide/svelte`, trait 1,8 px, sans remplissage), `crosshair` pour la branche courante ; `camelCase` en TypeScript ; interface en anglais ; texte ≥ 12 px, focus visible, jamais la couleur seule, 3:1 pour lanes et nœuds ; graphe virtualisé à 60 images/s (10 000 commits en moins de 3 s).

## Contexte technique
- Dépend de S-67 (ligne WIP présente seulement s'il y a des changements : le nœud et le trait n'existent que dans ce cas) et de S-61 (colonne des refs, `RefLabel` unique par ligne). Aucun point « reporter vers S-74 » dans les fiches existantes.
- `src/lib/components/CommitNode.svelte` : prop `wip` (booléen), `class:wip`, `data-wip`, style `.node.wip` (ligne 70), initiales masquées si `wip` : devenir un cercle vide au contour en pointillés, couleur de la lane de la courante, sans initiales.
- `src/lib/components/CommitGraph.svelte` : prop `wip` (`{ count } | null`), ligne `.row.wip`, nœud WIP sur la lane de HEAD, tronçons de lanes SVG par ligne (liste virtualisée : le trait WIP doit se tracer sur les lignes entre WIP et le dernier commit de la courante, y compris quand ces lignes sont hors de la zone rendue au départ ; défilement à 60 images/s). Le trait passe devant les autres lanes (ordre de rendu SVG, ou trait dessiné après elles) et l'autre lane s'interrompt à chaque croisement (par exemple un petit écart de la lane croisée, ou un contour de la couleur du fond autour du trait). Tests : `CommitGraph.test.ts`, `CommitNode.test.ts`.
- `src/lib/components/RefLabel.svelte` : icônes actuelles Monitor (locale), Cloud (distante), Tag, Archive ; ajouter `import Crosshair from "@lucide/svelte/icons/crosshair"` pour la branche courante, à la place de Monitor, avec nom en `font-weight: 600` (aujourd'hui 600 et 400 déjà utilisés ailleurs, relire le style) ; la `RefLabel` `origin/…` du même commit (étiquette à deux icônes, S-61) et `BranchSidebar` ne changent pas. Tests : `RefLabel.test.ts`. Repérer comment le composant sait qu'une ref est « courante » (`repository.refs`, `kind === "branch" && current`) et ne l'ajouter en prop que si elle manque.
- Écrans : `ux/ecrans/history.md` (puces « Ligne WIP et lane » et « Branche courante », 26/11/2026), `ux/ecrans/communs.md` (`RefLabel`), maquette `ux/maquettes/history.html` (sections 1 et 2), « Direction visuelle » de `ux.md`.
- Hors lueur : la lueur Halo du nœud et du trait est S-75.
- Fixtures et e2e : `fixtures/wip.sh` (3 commits, changements non commités) ; pour CA-39, il faut un dépôt avec une autre lane qui passe entre WIP et le dernier commit de la courante : compléter une fixture existante ou en ajouter une (`fixtures/` ; voir `e2e/helpers.ts` pour l'usage `sh <script>`), pour CA-40 une branche courante avec `origin/<même nom>` sur le même commit (`fixtures/refs.sh`). Specs e2e existantes à adapter si elles lisent l'icône locale ou le nœud WIP : `e2e/refs.spec.ts`, `e2e/refs-column.spec.ts`, `e2e/graph.spec.ts` (performance, doit rester vert), Grep `data-wip` et `data-icon="local"` dans `e2e/` et `src/`.

## Interface à vérifier
- **Écrans et états** : `History` : ligne WIP avec nœud pointillé et trait pointillé vers le dernier commit de la courante, sur un dépôt où une autre lane passe entre les deux (croisement : trait devant, lane interrompue) · arbre propre (ni nœud WIP ni trait) · `RefLabel` de la branche courante avec ◎ et nom en gras, face à une autre branche locale (icône locale, nom non gras) et à `origin/…` sur le même commit · thème sombre et clair
- **Tailles d'écran** : 1 500×900 (portable, plein écran), 1 280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` par `pnpm dev:web` (port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-39 → test composant `CommitNode` / `CommitGraph` (nœud WIP sans initiales, contour pointillé, couleur de la lane de la courante ; trait présent entre WIP et le dernier commit de la courante, tracé après les autres lanes ; arbre propre : ni nœud ni trait) ; e2e sur dépôt avec lane croisée (trait en `stroke-dasharray`, ordre de rendu, lane croisée interrompue) et sur dépôt propre
- [ ] explorer-l-historique CA-40 → test `RefLabel` (courante : icône `crosshair` et nom en gras ; autre locale : icône locale, non gras ; `origin/…` identique à celle d'une non courante) ; e2e : `feature/profiles` courante avec `origin/feature/profiles` sur le même commit, et `BranchSidebar` inchangée

## Hors périmètre
- Lueur Halo du nœud WIP et du trait (S-75, `choisir-l-apparence` CA-17, `explorer-l-historique` CA-41).
- Cadre de sélection et navigation ↑ / ↓ (S-73).
- Logique d'apparition de la ligne WIP (S-67), colonne des refs (S-61), `BranchSidebar`, étiquette `origin/…`.
- Icônes de statut de fichier (S-72).

## Documentation à mettre à jour
- README, section « Graphe de `History` » : nœud WIP en cercle pointillé et trait pointillé vers le dernier commit de la courante, devant les autres lanes ; `RefLabel` de la courante avec cible ◎ et nom en gras ; fixture ajoutée si une est créée (section des fixtures).
- `.env.example` : aucune variable ajoutée ; rattrapage : rien constaté à ce stade (le dev vérifie).

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint`, `pnpm format:check`, `pnpm audit:deps`, `pnpm e2e` (parcours touchés), `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `f917e4b`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé (passage 1) : tests, lint, build verts ; fixture `wip-crossing.sh`, trait WIP en couche SVG, `RefLabel` courante ◎ | — |
| 2 | reviewer | revue 1 : `stories/S-74-revue-1.md` | validé (1 mineur) |
| 3 | dev | terminé (passage 2) : `.wip-link-gap` 6 vers 4, qualité verte | — |
| 4 | reviewer | revue 2 : `stories/S-74-revue-2.md` | validé (mineur résiduel acceptable) |

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (contour du trait WIP, thème sombre) : traiter (d'office), passage 2.
- Graisse de base des `RefLabel` 600 vers 400 : pris en compte (pour information).

### Après la revue 2
- Mineur 1 résiduel (bande étroite du contour en thème sombre, presque invisible à l'échelle 1) : conservé (d'office), la revue 2 n'exige aucun correctif ; l'éliminer demanderait de suivre le fond réel de chaque ligne.
