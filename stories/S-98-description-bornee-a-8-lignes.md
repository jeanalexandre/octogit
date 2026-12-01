# Story S-98 : Description bornée à 8 lignes puis défilement interne

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-98-description-bornee-a-8-lignes.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-98 (tranche valeur 22)
- Critères couverts : `specs/explorer-l-historique.md` CA-52 ; `specs/preparer-un-commit.md` CA-35
- Jobs servis : J-4, J-2
- Revue renforcée : non

## Objectif
Borner la description à 8 lignes (environ 160 px) puis la faire défiler en interne : en lecture dans `CommitDetail` (en-tête et fichiers immobiles), et en saisie dans `WorkingChanges` et dans le `CommitDetail` du dernier commit (Commit ou « Amend <sha> » toujours entièrement visible).

## Critères d'acceptation
- **explorer-l-historique CA-52** (ajouté le 30/11/2026) : Étant donné un commit dont la description fait 20 lignes, quand je le sélectionne, alors la description occupe dans `CommitDetail` au plus 8 lignes (environ 160 px de haut) et le reste défile à l'intérieur de cette zone ; quand je fais défiler la description jusqu'à sa fin, alors l'en-tête du commit et la liste des fichiers ne bougent pas. Étant donné une description de 3 lignes, alors elle s'affiche entière, sans défilement.
- **preparer-un-commit CA-35** (ajouté le 30/11/2026) : Étant donné le champ Description de `WorkingChanges`, quand j'y saisis 3 lignes, puis 8, alors sa hauteur croît avec le nombre de lignes et vaut, à 8 lignes, 8 fois la hauteur d'une ligne de texte (environ 160 px) ; quand j'en saisis 20, alors sa hauteur reste celle de 8 lignes, les 20 lignes sont conservées et atteignables en faisant défiler le champ lui-même, et le bouton Commit reste entièrement visible à la même position qu'avec 8 lignes, sans faire défiler le panneau. Étant donné un arbre propre et le dernier commit sélectionné dont la description fait 20 lignes, alors le champ Description de son `CommitDetail` (CA-27) a la même hauteur de 8 lignes, défile en interne, et « Amend <sha> » reste entièrement visible avec la ligne d'identité dessous (CA-29). Dans les deux cas, le message committé contient les 20 lignes (CA-12, CA-28) (décision de l'humain du 30/11/2026).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`, avec pont de test et dépôts d'exemple) ; `pnpm tauri dev` pour la fenêtre (port 1420, non isolé)
- Fichiers générés : aucun touché (`src/lib/bindings.ts` par `pnpm gen:bindings`, pas de changement de contrat)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs ; aucune couleur nouvelle
- Conventions : CSS natif, styles propres à chaque composant Svelte ; composants dans `src/lib/components/` ; aucune dépendance nouvelle ; texte ≥ 12 px, focus visible, tout au clavier ; interface en anglais ; Conventional Commits en anglais ; chaque critère couvert par au moins un test

## Contexte technique
- `src/lib/components/CommitDetail.svelte` : lecture, `<p class="body">{body}</p>` (l. 348, style `.body` l. 522 : `color: var(--muted); white-space: pre-wrap;`) : lui donner une hauteur maximale de 8 lignes (160 px) et `overflow-y: auto`. Le `<section class="detail">` (style l. 387) a déjà `overflow-y: auto` : l'en-tête (`h2`, `.meta`, `h3`, `.files`) doit rester immobile quand seule la description défile. Variante éditable (`editable`, l. 303 à 345) : `<textarea rows="4">` de Description (l. 316), `.field textarea` (l. 545, `resize: vertical`, `padding: 5px 8px`, `font-size: 13px`), puis le bouton `.amend` et la ligne d'identité dessous.
- `src/lib/components/WorkingChanges.svelte` : `<textarea rows="4" bind:value={description}>` (l. 189), `.field textarea` (l. 376), conteneur `.changes` (l. 293, `overflow-y: auto`, `height: 100%`) ; Commit est dans `.form` (l. 182), sous la case Amend.
- Même comportement dans les deux champs de saisie : hauteur proportionnelle au nombre de lignes jusqu'à 8, puis fixe, défilement dans le champ. Le navigateur embarqué (macOS 13) ne garantit pas `field-sizing: content` : ajuster la hauteur à la saisie (`scrollHeight` plafonné) ou par un calcul sur le nombre de lignes, sans dépendance. Fixer une `line-height` explicite (20 px) pour que 8 lignes valent 160 px ; désactiver `resize: vertical` sur ces deux champs, sinon la hauteur n'est plus celle du critère. Le texte long reste conservé tel quel (aucune troncature de la valeur).
- Le message committé ou amendé contient les 20 lignes : ne pas toucher à `oncommit` / `onamend` (`description` reste la valeur brute, `split` de la l. 112 de `WorkingChanges` et l. 148 de `CommitDetail`).
- Un helper partagé (hauteur plafonnée d'un `textarea`, ou une action Svelte) est possible, dans `src/lib/` ; ne pas dupliquer la constante de 8 lignes / 20 px.
- Écrans et composants de `ux.md` : `History` (`ux/ecrans/history.md`), composants `CommitDetail` et `WorkingChanges` ; panneau de droite `<aside class="panel">` dans `src/lib/screens/History.svelte` (l. 975 à 1029, style `.panel` l. 1080). Direction visuelle de `ux.md` : « Neon », SF Pro 13 px (messages de commit 14 px), rayon 5 px des champs, 8 px entre blocs, 14 px de marge ; pas de maquette dédiée.
- Tests existants à étendre : `src/lib/components/CommitDetail.test.ts`, `src/lib/components/WorkingChanges.test.ts` ; e2e : `e2e/working-changes.spec.ts`, `e2e/amend-detail.spec.ts`, `e2e/commit.spec.ts`. jsdom ne calcule pas la mise en page : les mesures de hauteur et de position (160 px, bouton Commit à la même position, en-tête immobile) se prouvent en e2e (`boundingBox`, `scrollHeight`, `scrollTop`) ; Vitest vérifie le contrat de classes et de styles posés et la valeur conservée.
- Fixtures : les dépôts d'exemple existants suffisent si un commit à description de 20 lignes peut se fabriquer dans le test e2e (`git commit -F`) ; sinon l'ajouter à un script de `fixtures/` sans toucher aux fixtures partagées.

## Interface à vérifier
- **Écrans et états** : `History` : `CommitDetail` en lecture d'un commit à description de 20 lignes (défilée jusqu'à la fin, en-tête et fichiers immobiles) et de 3 lignes (entière, sans défilement) ; `WorkingChanges` avec Description à 3, 8 et 20 lignes (Commit entièrement visible, même position à 8 et 20 lignes, panneau sans défilement) ; `CommitDetail` du dernier commit sur arbre propre avec Description de 20 lignes (« Amend <sha> » et ligne d'identité visibles). Thèmes sombre et clair.
- **Tailles d'écran** : 1500×900 (plein écran, portable au bureau et second écran à la maison) ; 1280×720 (fenêtre minimale de `stack.md`)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`, ou `OCTOGIT_PORT` de `.env.local`)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-52 → e2e : commit de 20 lignes de description sélectionné ; hauteur de la zone de description au plus 160 px, `scrollHeight` > `clientHeight` ; faire défiler jusqu'à la fin laisse la position de l'en-tête et de la liste des fichiers inchangée ; commit de 3 lignes : zone sans défilement ; Vitest : la description lue porte le style borné
- [ ] preparer-un-commit CA-35 (WorkingChanges) → e2e : saisie de 3, 8 puis 20 lignes ; hauteur qui croît puis vaut 8 lignes (environ 160 px) ; avec 20 lignes, valeur intacte (20 lignes), champ défilable, bouton Commit entièrement visible à la même position qu'avec 8 lignes, `scrollTop` du panneau inchangé ; le commit contient les 20 lignes
- [ ] preparer-un-commit CA-35 (CommitDetail, dernier commit) → e2e : arbre propre, dernier commit à description de 20 lignes ; champ de 8 lignes, défilement interne ; « Amend <sha> » et ligne d'identité entièrement visibles ; l'amend garde les 20 lignes (CA-28)

## Hors périmètre
- Le reste de la mise en page de `WorkingChanges` et de `CommitDetail` (boutons, listes de fichiers, ligne d'identité, Summary).
- La description d'autres écrans ou dialogues ; `InteractiveRebase`, `DiffView`.
- Les commandes Rust, le contrat des commandes (`bindings.ts`), le format du message committé, `ux.md`, `stack.md`, les specs.
- Aucune dépendance nouvelle.

## Documentation à mettre à jour
- `README.md` : compléter le paragraphe de `WorkingChanges` (« Sous les listes, `WorkingChanges` a les champs Summary et Description… ») et celui de « Corriger le message du dernier commit depuis `CommitDetail` » : Description bornée à 8 lignes (environ 160 px), défilement interne, Commit et « Amend <sha> » toujours visibles ; ajouter la lecture bornée de la description dans le paragraphe qui décrit le clic sur un commit (`CommitDetail`) ; citer les tests ajoutés.
- `.env.example` : aucune variable ajoutée ; à jour.
- Rattrapage : aucun retard constaté sur les 76 premières lignes du README et sur `.env.example`.

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-98
- Branche : story/S-98, base : main (a4a79a8)
- Fichier d'environnement local : .env.local (créneau 2 : OCTOGIT_PORT=1422, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-98/.dev-data/slot-2)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint`, `pnpm lint:rs`, `pnpm format:check`, `pnpm tauri build` (inclut `pnpm check`), plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/working-changes.spec.ts`, `pnpm e2e e2e/amend-detail.spec.ts`, `pnpm e2e e2e/commit.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; lint, format, build, 33 e2e liés verts ; `tokens.test.ts` rouge (S-99, décision humain) ; flaky Rust `detection_writes_nothing_in_a_repository` repassé vert seul | — |
| 1 | reviewer | CA-52 et CA-35 couverts ; 1 mineur (hauteur non recalculée au redimensionnement du volet) | validé (1 mineur) |

| 2 | dev | terminé ; `ResizeObserver` + test `descriptionBox.test.ts` ; lint, build, 33 e2e verts | — |
| 2 | reviewer | mineur 1 levé, aucun problème | validé |
| fin | story-runner | `pnpm e2e` : 732 passés, 1 échec `cherry-pick.spec.ts:211` (instable : 11/11 passés seul, non touché par la story) ; audit non lancé (lockfiles inchangés) | — |

## Décisions de l'humain

### Après la revue 1
- Mineur 1 (`fitDescription` sans `ResizeObserver`) : traiter (d'office), passage 2.
