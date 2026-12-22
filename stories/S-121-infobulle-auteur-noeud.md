# Story S-121 : Infobulle d'auteur sur le nœud

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-121-infobulle-auteur-noeud.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-121 (tranche valeur 33), dépend de S-104
- Critères couverts : `specs/explorer-l-historique.md` CA-56 (ajouté le 22/12/2026)
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Au survol ou au focus clavier du nœud d'un commit (cercle aux initiales ou point plein d'un merge), afficher une infobulle « Nom <adresse> », le même texte que celle de la colonne Auteur, ouverte au-dessus du nœud sans recouvrir le message ; aucune infobulle sur le WIP ni sur un stash.

## Critères d'acceptation
- **explorer-l-historique CA-56** (ajouté le 22/12/2026) : Étant donné un commit à un seul parent de « Valérie Olivier » (`v.olivier@pro-company.fr`), quand je survole son nœud (cercle aux initiales, CA-12) ou lui donne le focus clavier, alors une infobulle affiche « Valérie Olivier <v.olivier@pro-company.fr> », le même texte que l'infobulle de son nom dans la colonne Auteur (`specs/organiser-l-espace.md` CA-18), ouverte au-dessus du nœud, sans recouvrir le texte du message de cette ligne. Étant donné un commit de merge du même auteur, quand je survole son point plein de 12 px (CA-55) ou lui donne le focus clavier, alors la même infobulle s'affiche, au-dessus du point, sans recouvrir le message. Étant donné la ligne WIP ou une ligne de stash, quand je survole son nœud ou lui donne le focus clavier, alors aucune infobulle ne s'affiche.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`, pont de test et dépôts d'exemple) ; à couper après usage
- Fichiers générés : aucun touché (`src/lib/bindings.ts` par `pnpm gen:bindings`, non concerné)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres au composant Svelte, couleurs par les tokens ; infobulle `role="tooltip"` écrite à la main, au survol et au focus, sans bibliothèque ; texte ≥ 12 px ; focus visible ; WCAG AA ; tout au clavier ; aucune dépendance ajoutée ; noms d'interface en anglais ; Conventional Commits en anglais ; entrée de changelog en français sous « Unreleased » de `CHANGELOG.md` (la story change ce que voit l'utilisateur) ; commandes de qualité lancées telles quelles, sans `| tail`, `| grep` ni `2>&1` ; graphe en liste virtualisée, aucun calcul coûteux par ligne affichée

## Contexte technique
- Écrans et composants de `ux.md` : `CommitGraph` / `CommitNode` de `History` (`ux/ecrans/history.md`, maquette `ux/maquettes/history.html`), section « Direction visuelle » de `ux.md` (révision du 21/12/2026) ; `stack.md`, « Interface » (raison d'un contrôle désactivé : infobulle `role="tooltip"` à la main, comme celles de `CommitGraph`).
- Modèle à suivre : l'infobulle du nom d'auteur dans `src/lib/components/CommitGraph.svelte` : état `hoveredAuthor` / `focusedAuthor`, `aria-describedby` vers `author-tip-{commit.id}`, `<span role="tooltip" class="tooltip">{commit.author} &lt;{commit.authorEmail}&gt;</span>` (l. ~828-849) ; CSS `.tooltip`, `.who .tooltip` (au-dessus, bord gauche sur la colonne), `.who:hover, .who:focus-within { z-index: 5 }` (l. ~1341-1372). Gros fichier : repérer par `git grep -n "hoveredAuthor\|focusedAuthor\|node-slot\|tooltip" -- src/lib/components/CommitGraph.svelte`, lire par zones.
- Nœud : `<span class="node-slot" style="left: {x(commit.lane) - 12}px"><CommitNode author color stash merge fault /></span>` (l. ~785-795) ; le WIP : `<CommitNode author="" color={wipColor} wip />` (l. ~658) ; stash : `stashTargets.has(commit.id)`. L'infobulle s'ouvre sur le nœud (cercle de 24 px, ou point de 12 px dans la boîte de 24 px de `CommitNode.svelte`, `data-shape` `circle` / `dot`) et se pose au-dessus de lui ; la zone du graphe peut rogner (`overflow`) ou être couverte par l'en-tête collant (z-index 2) et la ligne du dessus : vérifier la visibilité, comme le fait `e2e/refs-column.spec.ts` pour CA-18. Le texte doit rester identique à celui de la colonne Auteur (même source `commit.author`, `commit.authorEmail` ; factoriser ou réutiliser le texte, pas de second format). Pas d'infobulle quand la colonne Auteur est masquée : le nœud garde la sienne (CA-56 ne dépend pas de la colonne).
- Focus clavier : le nœud doit pouvoir prendre le focus (même patron que le nom d'auteur : `tabindex="0"`, `svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_static_element_interactions`), sauf WIP et stash, qui ne sont pas focalisables. Vérifier l'effet sur la navigation clavier de `History` (↑ / ↓ entre lignes, `e2e/keyboard.spec.ts`) et sur les tests qui comptent les arrêts de Tab ; ne pas casser les gestes existants (clic, double-clic, clic droit sur la ligne). Le nom accessible du point de merge (`aria-label="merge"`, `role="img"`, S-104) et de la marque `✕ author` / `✕ committer` reste ; l'infobulle est reliée au nœud par `aria-describedby`.
- Tests existants à lire : `src/lib/components/CommitGraph.test.ts` (bloc « CommitGraph date tooltip », l. ~712), `src/lib/components/CommitNode.test.ts`, `e2e/refs-column.spec.ts` (l. 198-244 : modèle e2e de l'infobulle d'auteur, ligne « Single sign-on » de « Valérie Olivier », dépôt ouvert par `openRefColumn`), `e2e/graph.spec.ts` (l. ~392-398, infobulle de date), `e2e/stash.spec.ts`, `e2e/wip-node.spec.ts`. Tout `getByRole("tooltip")` existant avec `toHaveCount(0)` ou `toHaveCount(1)` doit rester juste : les nœuds ne montrent leur infobulle qu'au survol ou au focus.
- Fixtures : le dépôt d'`openRefColumn` contient « Valérie Olivier » ; pour un merge du même auteur, réutiliser `fixtures/branches.sh` (merge réel) ou ajouter une fixture et la noter dans le README ; stash : `e2e/stash.spec.ts`.

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair (Neon et Kraken) : nœud d'un commit simple survolé puis focalisé au clavier (infobulle « Nom <adresse> » au-dessus du nœud, message de la ligne non recouvert) ; point plein d'un merge survolé et focalisé ; ligne WIP et ligne de stash survolées et focalisées (aucune infobulle) ; première ligne du graphe sous l'en-tête collant (infobulle visible) ; colonne Auteur affichée et masquée ; Halo coché et décoché (le nœud garde sa lueur)
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-56 → unitaire `CommitGraph.test.ts` : survol puis focus du nœud d'un commit à un parent → `role="tooltip"` avec « Valérie Olivier <v.olivier@pro-company.fr> », identique au texte de l'infobulle de la colonne Auteur ; même chose pour un `CommitView` `merge: true` ; départ du survol ou du focus → plus d'infobulle
- [ ] explorer-l-historique CA-56 → unitaire `CommitGraph.test.ts` : nœud du WIP et nœud d'une ligne de stash, survol et focus → aucun `role="tooltip"`, nœud non focalisable
- [ ] explorer-l-historique CA-56 → e2e (`e2e/refs-column.spec.ts` ou nouveau fichier) sur « Single sign-on » : survol puis focus clavier du nœud → texte exact, police ≥ 12 px, bas de l'infobulle au plus au haut du nœud, ne recouvre pas le bouton du message, rien ne la couvre (`elementFromPoint`), reste sous l'en-tête des colonnes ; la même vérification sur le point d'un merge ; WIP et stash : aucune infobulle

## Hors périmètre
- L'infobulle du nom d'auteur et celle de la date (inchangées), la colonne Auteur, le calcul des lanes et des arêtes, la forme des nœuds (S-4, S-63, S-104), la marque J-13, la lueur Halo, `CommitDetail`.
- Aucun changement Rust, contrat (`CommitView` : `author` et `authorEmail` existent déjà) ou dépendance.
- `ux.md`, `ux/`, `stack.md`, specs : déjà amendés ; ne pas les éditer.

## Documentation à mettre à jour
- `docs/features/history-graph.md` : ligne 9 (nœuds) et ligne 41 (infobulle du nom d'auteur) : ajouter que le nœud d'un commit (cercle ou point de merge) a la même infobulle « Name `<address>` » au survol et au focus clavier, ouverte au-dessus du nœud sans recouvrir le message, et qu'aucune n'apparaît sur le WIP ni sur un stash.
- `CHANGELOG.md` : entrée en français sous « Unreleased » (infobulle d'auteur sur le nœud d'un commit).
- README et `.env.example` : à jour, aucun rattrapage ; rien à changer.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/refs-column.spec.ts`, `pnpm e2e e2e/graph.spec.ts`, `pnpm e2e e2e/keyboard.spec.ts`, `pnpm e2e e2e/stash.spec.ts`, `pnpm e2e e2e/wip-node.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `88ff96e`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; vérifications vertes (97 e2e liés) ; écarts : nœud avec `aria-label`, infobulle `.node-tip` hors `.lanes`, e2e merge sur « Alice Martin » | — |
| 1 | reviewer | `stories/S-121-revue-1.md` : 3 mineurs | validé |
| 2 | dev | terminé ; 3 mineurs traités (`role="group"`, `onTop`, test première ligne) ; vérifications vertes | — |
| 2 | reviewer | `stories/S-121-revue-2.md` : aucun problème | validé |
| fin | run de fin | `pnpm e2e` (886 tests) vert ; `pnpm audit:deps` non lancé (aucun verrou modifié) | — |

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (`aria-label` sur span sans rôle) : traiter (d'office), passage 2.
- Mineur 2 (variable `covered` à l'envers) : traiter (d'office), passage 2.
- Mineur 3 (première ligne sous l'en-tête collant non testée) : traiter (d'office), passage 2.
