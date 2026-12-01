# Story S-96 : Désélection par clic simple isolé et panneau de droite masqué

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-96-deselection-clic-simple.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-96 (tranche valeur 22) : « Désélection : clic simple isolé sur la ligne sélectionnée (jamais un double-clic), panneau de droite masqué, message élargi, graphe et colonnes inchangés ; resélection par clic, recherche ou ↑ / ↓ (première touche : la même ligne), panneau revenu à sa largeur fixe ». Dépend de S-94.
- Critères couverts : `specs/explorer-l-historique.md` CA-48, CA-49 ; `specs/organiser-l-espace.md` CA-22 (specs validées le 30/11/2026)
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Un clic simple isolé sur la ligne sélectionnée (commit, stash ou WIP) la désélectionne et masque le panneau de droite ; un clic, la recherche ou ↑ / ↓ resélectionnent et ramènent le panneau à sa largeur fixe, sans jamais le masquer pendant un double-clic.

## Critères d'acceptation
- **explorer-l-historique CA-48** (ajouté le 30/11/2026) : Étant donné le commit C1 sélectionné et son `CommitDetail` à droite, quand je fais un clic simple isolé sur la ligne de C1, alors aucune ligne n'est sélectionnée ni encadrée, le panneau de droite est masqué et le graphe occupe toute la largeur laissée par `BranchSidebar` ; de même, un clic simple isolé sur la ligne WIP sélectionnée masque `WorkingChanges`. Quand je clique ensuite sur une ligne, ou qu'une sélection est faite par la recherche (CA-19, CA-20), alors cette ligne est sélectionnée et le panneau revient avec la même largeur qu'avant d'être masqué, avec le contenu de cette ligne (`CommitDetail` ou `WorkingChanges`). Étant donné C1 sélectionné, quand je double-clique sur sa ligne, son nœud ou une de ses `RefLabel` (checkout compris), alors C1 reste sélectionné et le panneau reste affiché du début à la fin du geste, sans être masqué un instant. Aucun autre geste que le clic simple isolé sur la ligne sélectionnée ne masque le panneau.
- **explorer-l-historique CA-49** (ajouté le 30/11/2026) : Étant donné une ligne désélectionnée (CA-48), panneau masqué, et le focus dans le graphe hors champ de saisie, quand je fais ↑ ou ↓, alors cette même ligne est de nouveau sélectionnée, quel que soit le sens, et le panneau revient avec son contenu ; il en va de même pour la première ligne avec ↑ et pour la dernière avec ↓ ; les touches suivantes se comportent comme dans CA-37.
- **organiser-l-espace CA-22** (ajouté le 30/11/2026) : Étant donné une ligne sélectionnée et le panneau `WorkingChanges` ou `CommitDetail` affiché à sa largeur fixe, quand la ligne est désélectionnée (`specs/explorer-l-historique.md` CA-48), alors le panneau n'est plus affiché, `CommitGraph` s'étend jusqu'au bord droit de la fenêtre, la colonne du message prend toute la place libérée, et la largeur du graphe et des colonnes refs, auteur, date et SHA ne change pas ; quand une ligne est de nouveau sélectionnée, alors le panneau revient à cette même largeur fixe ; aucun geste ne règle la largeur du panneau.

## Décisions de l'humain
### Fiche (01/12/2026)
1. Ligne mémorisée disparue avant la première touche ↑ / ↓ : réponse a (décision de l'humain, 01/12/2026) : comportement actuel sans sélection, ↓ sélectionne la première ligne, ↑ ne fait rien

### Après la revue 1
1. Mineur « fenêtre de double-clic fixe à 350 ms, clignotement du panneau sur un double-clic lent » : traiter (d'office) : élargir la fenêtre (500 ms) pour couvrir les réglages OS lents, CA-48 exigeant que le panneau ne soit jamais masqué pendant un double-clic.

### Après la revue 2
1. Mineur « README.md:49 dit 350 ms, le code 500 ms » : traiter (d'office) : corriger la valeur dans le README.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs) ; aucune couleur nouvelle attendue
- Conventions : CSS natif, sans framework ; styles propres au composant Svelte ; focus visible ; composants Svelte au nom exact de `ux.md` ; graphe en liste virtualisée HTML (objectif 10 000 lignes en moins de 3 s, 60 images/s) ; aucune dépendance ajoutée ; noms d'interface en anglais.

## Contexte technique
- Specs et direction : `specs/explorer-l-historique.md` (CA-35, CA-36, CA-37, CA-38, CA-48, CA-49) ; `specs/organiser-l-espace.md` (CA-22) ; `ux/ecrans/history.md`, ligne `CommitGraph` / `CommitNode` / `RefLabel` (« panneau de droite … masqué à la désélection ») et « Sélection et clavier » ; `ux.md`, « Direction visuelle ». Pas de maquette propre à cette story.
- `src/lib/screens/History.svelte` (gros fichier : `git grep -n`, lecture par zones) :
  - État : `wipSelected` (l. 294), `selected` (l. 295), `detail`, `amendable` ; `selectWip()` (l. 320) ; `select(id)` (l. 358, charge `loadDetail`) ; effet l. 346 (arbre propre : sélectionne le dernier commit « quand `wipSelected` » : il ne doit pas se déclencher sur une ligne désélectionnée) ; `stepRow` (l. 481, `at < 0` donne aujourd'hui ↓ = ligne 0, ↑ = rien : à remplacer pour l'état désélectionné par « la même ligne » avant la première touche) ; `onkeydown` (l. 491) ; `graphRows` (l. 472, `null` = WIP) ; `reveal`/`pick` (l. 392-411) pour la recherche.
  - Aujourd'hui « aucune sélection » n'existe pas : `selected === null` avec `wipSelected` faux n'est jamais atteint, et `{:else if selected !== null}` (l. 1027) montre un panneau vide pendant la lecture. Ajouter l'état désélectionné (`wipSelected` faux, `selected` nul, `detail` nul) avec la mémoire de la dernière ligne désélectionnée (WIP ou id) ; le panneau (`<aside class="panel">`, `.panel { flex: none; width: 340px }` l. 1080) n'est rendu que si une ligne est sélectionnée, donc aucune largeur ne se règle (CA-22).
  - Le panneau garde sa place pendant la lecture du détail (l. 1027-1029) : conserver pour une sélection ordinaire.
  - Autres lecteurs de `selected` à vérifier dans l'état désélectionné : `selectedStash` (l. 780), `stepSearch` (l. 450), la lecture en échec de `select` (rétablit `before`).
- `src/lib/components/CommitGraph.svelte` (gros fichier) : `onclick` du bouton `.summary` de la ligne de commit (l. 554, `onselect(commit.id)`) et de la ligne WIP (l. 432, `onselectwip`) ; `aria-current` indique la ligne sélectionnée. Ajouter une prop de désélection (ex. `ondeselect`) : clic sur la ligne déjà sélectionnée = clic simple isolé. Le clic simple isolé se reconnaît sans jamais masquer le panneau pendant un double-clic : décision différée jusqu'à la fin de la fenêtre de double-clic, annulée par un second clic ou un `dblclick` sur la ligne (le double-clic sur la ligne, le nœud ou une `RefLabel` ne désélectionne jamais, pas même un instant). Une activation au clavier (Entrée, Espace sur `.summary`, `event.detail === 0`) n'est pas un clic simple : elle ne désélecte pas. Un clic sur une ligne non sélectionnée la sélectionne tout de suite, sans délai.
  - Largeur du graphe : défaut figé à l'ouverture du dépôt (`frozen`, l. 205-254, `settled`) : la zone s'élargit à la désélection sans recalculer ce défaut, et la largeur réglée par glisser ne bouge pas ; colonnes refs, auteur, date, SHA gardent leurs largeurs ; la colonne du message prend la place libérée (`template`, `--columns`).
  - Cadre `.frame` (l. 411 WIP, l. 452 commit) : retiré quand rien n'est sélectionné (déjà conditionné par `wipSelected` / `selected`).
- S-94 (en cours juste avant) modifie la bande et le survol de `.row` dans `CommitGraph.svelte` et remplace `[data-trait]` par un repère de bande : partir du code tel que S-94 l'a laissé, ne pas toucher à ces styles.
- Tests existants à lire : `src/lib/screens/History.test.ts` (CA-35 l. 470-530, CA-37 l. 1667-1736, CA-38 l. 1742-1811), `src/lib/components/CommitGraph.test.ts` (CA-36 l. 74-99) ; e2e `e2e/graph-arrows.spec.ts` (CA-36, CA-37, CA-38), `e2e/panel.spec.ts`, `e2e/graph-width.spec.ts`, `e2e/checkout.spec.ts`, `e2e/refs.spec.ts`, `e2e/working-changes.spec.ts` (CA-35 l. 223), `e2e/commit.spec.ts` (l. 80) : tout test qui clique la ligne déjà sélectionnée pour autre chose que la désélection doit être adapté sans changer son objet. En jsdom, `fireEvent.click` / `userEvent.click` donnent `detail` 0 ou 1 selon l'API : régler `detail: 1` dans les tests de clic simple.

## Interface à vérifier
- **Écrans et états** : `History`, thèmes sombre et clair : commit sélectionné avec `CommitDetail` puis désélectionné par clic simple (panneau absent, graphe et colonnes refs, auteur, date, SHA aux mêmes largeurs, message élargi, aucun cadre) ; ligne WIP sélectionnée avec `WorkingChanges` puis désélectionnée ; resélection par clic, par recherche (↵ / résultat suivant) et par ↑ puis ↓ (panneau revenu à 340 px) ; double-clic sur la ligne, le nœud et une `RefLabel` : panneau jamais masqué ; colonne SHA masquée puis réaffichée dans l'état désélectionné.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-48 → unitaire `History.test.ts` et `CommitGraph.test.ts` : un clic simple (`detail: 1`) sur la ligne sélectionnée, après la fenêtre de double-clic, retire le panneau (`CommitDetail` puis `WorkingChanges`) et le cadre ; un clic sur une autre ligne, une sélection par la recherche rétablissent le panneau avec le contenu de la ligne ; un double-clic (deux clics + `dblclick`) sur la ligne, un clic puis un clic sur une `RefLabel` : panneau jamais retiré à aucun instant (observer le DOM à chaque événement) ; Entrée sur `.summary` sélectionné : sélection inchangée ; e2e `graph-arrows.spec.ts` (ou nouveau `deselect.spec.ts`) : mêmes parcours, avec un double-clic sur la `RefLabel` qui fait un checkout, la ligne reste sélectionnée
- [ ] explorer-l-historique CA-49 → unitaire `History.test.ts` : ligne désélectionnée, ↑ puis (autre cas) ↓ resélectionnent la même ligne, panneau revenu ; même chose depuis la première ligne avec ↑ et la dernière avec ↓ ; la touche suivante se comporte comme CA-37 ; ligne WIP désélectionnée puis ↓ : la ligne WIP, pas C1 ; e2e : ↑ / ↓ au clavier depuis la ligne désélectionnée
- [ ] organiser-l-espace CA-22 → e2e `graph-width.spec.ts` ou `panel.spec.ts` : aux trois tailles, mesures avant / après désélection : largeur du graphe et des colonnes refs, auteur, date, SHA identiques, `CommitGraph` jusqu'au bord droit de la fenêtre, colonne du message plus large de la largeur du panneau ; après resélection le panneau mesure de nouveau la même largeur fixe (340 px) ; aucune poignée de réglage sur le panneau

## Hors périmètre
- Bande, survol et rappel de branche (S-94), lane du WIP (S-95), colonnes redimensionnables et largeur du message d'au moins 200 px (S-97), description bornée (S-98), couleurs du rebase interactif (S-99), clic droit sans menu natif (S-100).
- Le contenu et les gestes de `CommitDetail` et `WorkingChanges`, `RefContextMenu`, le cadre et le fond de la ligne sélectionnée (CA-36), les raccourcis ↑ / ↓ dans les champs et menus (CA-38, inchangés).
- Une dépendance, `ux.md`, `stack.md`, `ux/`, specs, nouvelles couleurs, un contrat Rust ou `bindings.ts`.

## Documentation à mettre à jour
- `README.md`, ligne 47 (« ↑ / ↓ changent la ligne sélectionnée (WIP en première, sans bouclage) … ») : ajouter la désélection par clic simple isolé sur la ligne sélectionnée (panneau masqué, graphe et colonnes inchangés), la resélection par clic, recherche ou ↑ / ↓ (première touche : la même ligne) et l'absence de désélection au double-clic.
- Rattrapage : aucun écart constaté pour cette story ; `.env.example` : aucune (variables inchangées).

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-96
- Branche : story/S-96, base : main (eecfacb)
- Fichier d'environnement local : .env.local (créneau 1 : OCTOGIT_PORT=1421, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-96/.dev-data/slot-1)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/graph-arrows.spec.ts`, `e2e/panel.spec.ts`, `e2e/graph-width.spec.ts`, `e2e/checkout.spec.ts`, `e2e/refs.spec.ts`, `e2e/working-changes.spec.ts`, `e2e/commit.spec.ts`, `e2e/keyboard.spec.ts`, et chaque spec nouvelle ou adaptée)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `eecfacb3b3b1c26ca9a583a3be879726a96f0d73`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | passage 1 : terminé, vérifications ✅, 118 e2e liés passés, rouge non constaté | |
| 1 | reviewer | revue 1 : `stories/S-96-revue-1.md`, 1 mineur (fenêtre de double-clic fixe 350 ms) | validé |
| 2 | dev | passage 2 : fenêtre 500 ms, vérifications ✅, 118 e2e liés passés | |
| 2 | reviewer | revue 2 : `stories/S-96-revue-2.md`, 1 mineur (README dit 350 ms) | validé |
| 3 | dev | passage 3 : README 350 vers 500 ms, `pnpm format:check` ✅ | |
| 3 | reviewer | revue 3 : `stories/S-96-revue-3.md`, aucun problème | validé |
| fin | story-runner | run de fin : `pnpm e2e` complet ✅ (exit 0) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) | |
