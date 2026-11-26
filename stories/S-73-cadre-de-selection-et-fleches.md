# Story S-73 : Cadre de la ligne sélectionnée et navigation ↑ / ↓ dans le graphe

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-73-cadre-de-selection-et-fleches.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-73 (tranche valeur 17)
- Critères couverts : `specs/explorer-l-historique.md` CA-36, CA-37, CA-38
- Jobs servis : J-1, J-4
- Revue renforcée : non

## Objectif
La ligne sélectionnée du graphe (commit, stash ou WIP) est encadrée d'un seul cadre de la colonne Graph à la colonne SHA, et ↑ / ↓ passent d'une ligne à l'autre (WIP en première, sans bouclage, graphe défilé pour garder la sélection visible), sans effet dans un champ de saisie, un menu, un dialogue ou `BranchSidebar`.

## Critères d'acceptation
- **explorer-l-historique CA-36** : Étant donné une ligne du graphe sélectionnée (commit, stash ou ligne WIP), alors un seul cadre l'entoure, de la colonne Graph à la colonne SHA, avec une bordure de couleur `focus` et un fond `selection` ; aucune autre ligne n'a ce cadre ; quand je masque la colonne SHA (CA-13), le cadre s'arrête à la dernière colonne visible.
- **explorer-l-historique CA-37** : Étant donné la ligne WIP en tête du graphe, suivie des commits C1 (le plus récent) puis C2, et le focus dans le graphe ou le panneau de détail hors champ de saisie, quand la ligne WIP est sélectionnée et que je fais ↓, alors C1 est sélectionné et son `CommitDetail` occupe le panneau ; ↓ encore sélectionne C2 ; ↑ depuis C2 sélectionne C1, puis ↑ sélectionne la ligne WIP et `WorkingChanges` occupe le panneau. Sans ligne WIP (arbre propre), ↑ / ↓ parcourent les commits de la même façon. ↑ sur la première ligne et ↓ sur la dernière ne changent ni la sélection ni le panneau (pas de retour à l'autre bout). Quand la ligne nouvellement sélectionnée est hors de la zone visible, le graphe défile pour l'afficher, comme pour la recherche (CA-19).
- **explorer-l-historique CA-38** : Étant donné un commit sélectionné, quand je fais ↑ ou ↓ avec le focus dans Summary, Description, `SearchBox` ou une saisie en ligne de nom, alors la sélection du graphe et le contenu du panneau ne changent pas et le curseur se déplace dans le champ ; quand je fais ↑ ou ↓ alors qu'un `RefContextMenu`, le menu de `ThemeSwitch`, le sélecteur de branche, un dialogue ou le volet flottant de `BranchSidebar` est ouvert, ou avec le focus dans `BranchSidebar`, alors la touche agit dans ce composant seulement, et la sélection du graphe et le contenu du panneau ne changent pas.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test, dépôts d'exemple)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; probablement non touché ici)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`) ; couleurs par tokens seulement (`--focus`, `--selection`)
- Conventions : composants Svelte en `PascalCase` au nom de `ux.md` dans `src/lib/components/`, écrans dans `src/lib/screens/` ; CSS natif sans framework ; `camelCase` en TypeScript ; interface en anglais ; graphe en liste virtualisée HTML (pas de nouvelle bibliothèque : demander avant d'en ajouter) ; lint, texte ≥ 12 px, focus visible, jamais la couleur seule, contraste AA (3:1 focus, bordures).

## Contexte technique
- `stack.md` : Interface (rendu du graphe, accessibilité), Tests ciblés. Aucun changement technique.
- `ux/ecrans/history.md`, puce « Sélection et clavier » (26/11/2026) : cadre sur toute la largeur du graphe (bordure `focus`, fond `selection`, lueur avec Halo : la lueur est S-75, hors de cette story) ; ↑ ligne précédente (plus récente), ↓ suivante (plus ancienne), WIP comptée en première ; le panneau suit la sélection ; sans effet dans un champ de saisie, actif partout ailleurs ; Alt+↑ / Alt+↓ inchangés (ils agissent dans `ProfileSettings` et `InteractiveRebase`, ne pas les capter). Maquette `ux/maquettes/history.html` (section 1), « Direction visuelle » de `ux.md`.
- `src/lib/screens/History.svelte` : `selectWip()` (l. ~328), `select(id)` (l. ~367), `wipSelected`, `selected`, `showWip`, `repository.commits` ; le seul `onkeydown` existant (l. ~468, `<svelte:window {onkeydown} />` l. ~781) ne gère que Cmd+F. Y brancher ↑ / ↓ (ou un gestionnaire à la racine de la zone graphe + panneau). Ordre des lignes : WIP si `showWip`, puis les lignes affichées par `CommitGraph` (commits et stashes ; le filtre « Show matches only » retire des lignes : parcourir les lignes affichées). Garde : ignorer l'événement si `event.defaultPrevented`, si une touche modificatrice est pressée (Alt+↑ / ↓), si la cible est un champ (`input`, `textarea`, `select`, `contenteditable`, `SearchBox`), si un menu (`RefContextMenu`, menu de `ThemeSwitch`, sélecteur de branche), un dialogue ou le volet flottant de `BranchSidebar` est ouvert, ou si le focus est dans `BranchSidebar`. Un menu ouvert garde le focus et consomme ↑ / ↓ lui-même : vérifier par test.
- `src/lib/components/CommitGraph.svelte` : liste virtualisée, `scrollToCommit(id)` (l. ~129, défile si la ligne n'est pas entièrement visible : à réutiliser pour CA-37, comme la recherche CA-19, effet `reveal` l. ~154) ; ligne WIP `.row.wip` ; cadre de sélection actuel : `.band:has(.summary[aria-current="true"])` (l. ~863, bordure `--focus`, fond `--selection`, limité à la bande). À faire évoluer : un seul cadre englobant Graph à SHA (colonnes auteur, date, SHA comprises ; il s'arrête à la dernière colonne visible quand des colonnes sont masquées, CA-13), lignes commit, stash et WIP ; aucune autre ligne n'a de cadre. Vérifier que la ligne WIP sélectionnée est encadrée de même.
- Specs liées déjà livrées : recherche (CA-19, `stepSearch`, `pick`, `reveal` dans `History.svelte`) ; ne pas casser Entrée / Maj+Entrée de `SearchBox`.
- Tests existants à compléter : `src/lib/screens/History.test.ts`, `src/lib/components/CommitGraph.test.ts` (si présent), `e2e/graph.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/search.spec.ts`, `e2e/graph-width.spec.ts` (colonnes masquées). Fixtures : `fixtures/wip.sh` (ligne WIP + 3 commits), `fixtures/simple.sh` (arbre propre), `fixtures/` avec stash si besoin.
- Fiches existantes : S-67 (ligne WIP conditionnelle : `showWip`, `lastCommitId`, sélection initiale), S-56 (clavier et focus visible, menus, `restoreFocus`). Reports : aucun point « reporter vers S-73 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `History` : ligne WIP sélectionnée encadrée · commit sélectionné encadré, une seule ligne encadrée · stash sélectionné · colonne SHA masquée (cadre à la dernière colonne visible) · ↓ de WIP à C1 puis C2, ↑ jusqu'à WIP · ↑ sur la première et ↓ sur la dernière ligne (rien ne change) · ligne sélectionnée hors zone visible (graphe défilé) · focus dans Summary, `SearchBox`, menu ouvert, `BranchSidebar` (sélection inchangée)
- **Tailles d'écran** : 1 500×900 (portable, plein écran), 1 280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1422` par `pnpm dev:web` (port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-36 → test composant `CommitGraph` (une seule ligne encadrée parmi commit, stash, WIP ; cadre englobant jusqu'à la dernière colonne visible quand SHA masquée) ; e2e : cadre de la colonne Graph à la colonne SHA mesuré (boîte englobante), un seul cadre
- [ ] explorer-l-historique CA-37 → test composant `History` (WIP puis C1, C2 : ↓, ↓, ↑, ↑ ; arbre propre ; bornes sans bouclage ; panneau `CommitDetail` / `WorkingChanges`) ; e2e : sur 10 commits au moins, ↓ répété fait défiler le graphe et la ligne sélectionnée reste visible
- [ ] explorer-l-historique CA-38 → test composant : ↑ / ↓ avec le focus dans Summary, Description, `SearchBox`, saisie en ligne : sélection et panneau inchangés ; menu, dialogue, sélecteur de branche et `BranchSidebar` : sélection inchangée ; e2e au moins pour `SearchBox` et un `RefContextMenu` ouvert

## Hors périmètre
- Lueur Halo du cadre de sélection et du graphe (S-75), nœud WIP pointillé (S-74), `RefLabel` de la courante (S-74).
- Alt+↑ / Alt+↓ (inchangés), autres raccourcis Échap.
- Navigation ↑ / ↓ dans `BranchSidebar`, les menus ou `ThemeSwitch` (ils gardent la leur).
- Tout changement du cœur Rust ou des commandes Tauri.

## Documentation à mettre à jour
- README, section « Graphe de `History` » (l. ~50-60) : cadre unique de la ligne sélectionnée (Graph à SHA) ; ↑ / ↓ entre les lignes (WIP en première, sans bouclage, défilement), sans effet dans un champ, un menu, un dialogue ou `BranchSidebar`.
- README, section « Clavier et contraste » : mentionner ↑ / ↓ du graphe.
- `.env.example` : aucune variable ajoutée ; rattrapage : rien constaté.

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint`, `pnpm format:check`, `pnpm audit:deps`, `pnpm e2e` (parcours touchés), `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-73` ; branche `story/S-73` ; base `main`
- Fichier d'environnement local : `.env.local` (créneau 2) : `OCTOGIT_PORT=1422`, `OCTOGIT_DATA_DIR=.dev-data/slot-2`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe

## Journal
- Référence : `cde262fb41db6c8634ffd06e7a1d85eac27cf0e1` (merge-base main)

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | passage 1 terminé : tests, lint, build, e2e verts ; écarts non contractuels (`data-flyout` sur le volet de `BranchSidebar`, cadre `[data-frame]`, `scrollToCommit` corrigé, `contrast.spec.ts` adapté) | — |
| 1 | reviewer | `stories/S-73-revue-1.md` : 1 bloquant (volet flottant de `BranchSidebar` non testé) | à corriger |
| 2 | dev | rebase sur main (4747423, CA-24 de `refs.spec.ts` réparé) ; test du volet flottant avec rouge constaté sans `[data-flyout]` ; tests, lint, build, `pnpm e2e` (636) verts | — |
| 2 | reviewer | `stories/S-73-revue-2.md` : bloquant levé, contre-épreuve confirmée | validé |

## Décisions de l'humain
### Après la revue 2
- Point « pour information » (dialogue de CA-38 testé avec un `div role="dialog"` fabriqué) : pris en compte (pour information). Aucune note de production.
