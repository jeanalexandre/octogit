# Story S-72 : Icônes de statut de fichier

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-72-icones-de-statut-de-fichier.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-72 (tranche valeur 17)
- Critères couverts : `specs/explorer-l-historique.md` CA-24 (évolution), CA-42 ; `specs/preparer-un-commit.md` CA-3 (évolution), CA-31 ; `specs/revenir-en-arriere.md` CA-13 (évolution) ; `specs/resoudre-les-conflits.md` CA-1 (évolution) ; `specs/choisir-l-apparence.md` CA-18
- Jobs servis : J-2, J-4, J-9, J-14, J-15
- Revue renforcée : oui (architecture : le contrat `ConflictEntry` / `ConflictEntryView` gagne un champ de statut, nécessaire à l'icône des fichiers « Auto-merged » ; il n'en porte aucun aujourd'hui)

## Objectif
Remplacer toute lettre ou marque de statut de fichier (M / A / D / R, `!`, `✓`, `·`) par un composant d'icône Lucide unique, avec infobulle du nom du statut, dans `CommitDetail`, `WorkingChanges`, `DiffView`, `ResetHardDialog` et `ConflictResolver`, avec un contraste 3:1 dans les quatre combinaisons de thème.

## Critères d'acceptation
- **explorer-l-historique CA-24** (modifié le 26/11/2026) : Étant donné un graphe affiché, quand je clique sur un commit, alors `CommitDetail` s'affiche à droite avec son message, son auteur, sa date, son SHA, l'état signé ou non signé, et la liste de ses fichiers modifiés ; devant chaque nom de fichier, une icône de 16 px porte son statut, sans aucune lettre M / A / D : crayon (modifié), + (ajouté), − (supprimé), → (renommé) ; au survol de l'icône, une infobulle affiche le nom du statut (« Modified », « Added », « Deleted », « Renamed ») ; les icônes ? (non suivi) et ⚠ (conflit) sont celles de `ux/ecrans/communs.md`.
- **explorer-l-historique CA-42** (ajouté le 26/11/2026) : Étant donné `DiffView` en mode commit ouvert sur un fichier modifié, alors devant le nom du fichier, en tête de `DiffView`, l'icône de statut de CA-24 (crayon) s'affiche, sans lettre, et son survol affiche l'infobulle « Modified » ; quand je passe à un fichier ajouté, supprimé ou renommé (CA-27), alors l'icône et l'infobulle deviennent celles de ce statut (+ « Added », − « Deleted », → « Renamed »).
- **preparer-un-commit CA-3** (modifié le 26/11/2026) : Étant donné `WorkingChanges`, alors les fichiers sont répartis en « Unstaged · n » et « Staged · n », chacun avec son chemin précédé d'une icône de 16 px qui porte son statut, sans aucune lettre M / A / D : crayon `warning` (modifié), + `success` (ajouté), − `danger` (supprimé), → (renommé), ? (non suivi), ⚠ (conflit) ; au survol de l'icône, une infobulle affiche le nom du statut (« Modified », « Added », « Deleted », « Renamed », « Untracked », « Conflict »).
- **preparer-un-commit CA-31** (ajouté le 26/11/2026) : Étant donné `DiffView` ouvert depuis `WorkingChanges` sur un fichier modifié (mode travail, CA-6, ou indexé, CA-24), alors devant le nom du fichier, en tête de `DiffView`, l'icône de statut de CA-3 (crayon) s'affiche, sans lettre, et son survol affiche l'infobulle « Modified » ; quand je passe à un fichier ajouté, supprimé, renommé ou non suivi (CA-9), alors l'icône et l'infobulle deviennent celles de ce statut (+ « Added », − « Deleted », → « Renamed », ? « Untracked »).
- **revenir-en-arriere CA-13** (modifié le 26/11/2026) : Étant donné la même situation et 3 fichiers suivis modifiés, quand je choisis Hard, alors `ResetHardDialog` s'ouvre sans rien modifier : titre « Hard reset feature/profiles to c41d8e0? », « 2 commits and 3 modified files will be lost. », la liste des 2 commits (SHA abrégé, résumé) et des 3 fichiers (icône de statut, chemin), Cancel et Hard reset. Étant donné rien à perdre, alors le dialogue s'ouvre avec le même titre, « Nothing will be lost: no commits or modified files. », et les mêmes boutons Cancel et Hard reset.
- **resoudre-les-conflits CA-1** (modifié le 26/11/2026) : Étant donné un merge, un rebase, un cherry-pick ou un revert lancé dans Octogit qui s'arrête sur un conflit, alors `ConflictResolver` s'ouvre. Ses fichiers sont groupés en « Conflicted · n », « Resolved · n » et « Auto-merged · n ». Chaque fichier porte un statut lisible sans la couleur, sous la forme d'une icône de 16 px devant son nom (`ux/ecrans/communs.md`, « Statut de fichier ») : ⚠ pour un fichier de Conflicted, ✓ pour un fichier de Resolved, et l'icône de son statut (crayon modifié, + ajouté, − supprimé, → renommé) pour un fichier de Auto-merged. Aucune des marques `!` et `·` ne s'affiche. Au survol, l'icône affiche le nom du statut (« Conflict », « Resolved », « Modified », « Added », « Deleted », « Renamed »). Les fichiers listés sont ceux que `git status` donne en conflit ou fusionnés.
- **choisir-l-apparence CA-18** (ajouté le 26/11/2026) : Étant donné chacune des quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non, alors chaque icône de statut de fichier (crayon `warning` modifié, + `success` ajouté, − `danger` supprimé, → renommé, ? non suivi, ⚠ conflit) atteint un contraste de 3:1 sur le fond de sa ligne, que la ligne soit sélectionnée ou non, dans `WorkingChanges`, `CommitDetail`, `ConflictResolver` et `DiffView`.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test et dépôts d'exemple) ; `pnpm tauri dev` pour l'application
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (à relancer : `ConflictEntry` change), jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs : `warning`, `success`, `danger`, `selection`, `focus`)
- Conventions : composant Svelte en `PascalCase` dans `src/lib/components/` ; icônes `@lucide/svelte/icons/<nom>` (16 px, trait 1,8 px, sans remplissage), déjà utilisées ainsi ; CSS natif, couleurs par tokens seulement ; interface en anglais ; jamais d'information portée par la couleur seule ; `snake_case` en Rust, `camelCase` en TypeScript ; types Tauri générés par `tauri-specta`

## Contexte technique
- Icônes (stack.md « Interface », choix du 26/11/2026) : `pencil` (modifié), `plus` (ajouté), `minus` (supprimé), `arrow-right` (renommé), `circle-help` (non suivi), `triangle-alert` (conflit), `check` (résolu). Couleurs de `ux/ecrans/communs.md` « Statut de fichier » : crayon `warning`, + `success`, − `danger` ; → ? ⚠ ✓ : couleur à choisir dans les tokens existants, de sorte que CA-18 tienne (3:1). Infobulles : « Modified », « Added », « Deleted », « Renamed », « Untracked », « Conflict », « Resolved » (✓ seulement dans `ConflictResolver`).
- Composant à créer : un seul composant d'icône de statut, `src/lib/components/FileStatusIcon.svelte` (nom à confirmer par dev selon la convention du repo), pris par les cinq écrans. Il porte l'infobulle (`title`, comme les autres composants) et un nom accessible. Un test Vitest dédié.
- Sites actuels à reprendre (une table `LETTERS` locale et un `<span class="status …">` dans chacun) :
  - `src/lib/components/CommitDetail.svelte` (`LETTERS` l. 138, rendu l. 353, style `.status` l. 647)
  - `src/lib/components/WorkingChanges.svelte` (`LETTERS` l. 57, rendu l. 262, style `.status` l. 478) ; garder le libellé « Conflict » existant (l. 264) s'il ne contredit pas CA-3, sinon le retirer
  - `src/lib/components/ResetHardDialog.svelte` (`LETTERS` l. 39, rendu l. 104, style `.letter` l. 187)
  - `src/lib/screens/DiffView.svelte` (`LETTERS` l. 124, rendu l. 294 en tête de la vue, styles `.status` l. 576 à 598) ; couvre les modes commit, travail et indexé
  - `src/lib/screens/ConflictResolver.svelte` : `GROUPS` porte `mark` `!`, `✓`, `·` (l. 59 à 62), rendus l. 221 et 227 en `aria-hidden` avec un `.sr` du nom du groupe (style `.mark` l. 392). Remplacer par l'icône : ⚠ (conflicted), ✓ (resolved), icône du statut du fichier (autoMerged).
- `ChangeStatusView` (`src/lib/bindings.ts` l. 436) : `modified | added | deleted | conflicted`. Il n'a ni « renamed » ni « untracked » côté vue ; relever ce que les écrans reçoivent déjà (`DiffView`, `WorkingChanges` pour `?`) et ne l'étendre que si une icône l'exige (contrat, regénérer `bindings.ts`).
- Contrat à étendre : `ConflictEntry` dans `crates/git/src/conflict.rs` (struct l. ~50 ; fichiers « Auto-merged » construits l. 297 à 310 par `git diff --cached --name-only -z`, sans statut) et sa vue dans `src-tauri/src/conflict.rs`. Il faut un statut par fichier « Auto-merged » (modifié, ajouté, supprimé, renommé), par ex. `git diff --cached --name-status -z`. Test dans `crates/git/tests/conflict.rs`. Ne pas toucher aux fichiers « Conflicted » et « Resolved » (statut implicite : ⚠ et ✓).
- Écrans et composants de `ux.md` : `ux/ecrans/communs.md` section « Statut de fichier » ; `ux.md` « Direction visuelle », puces « Icônes » et « Statut des fichiers » ; écrans `History` (`CommitDetail`, `WorkingChanges`), `DiffView`, `ResetHardDialog` (`ux/ecrans/dialogues.md`), `ConflictResolver`. Maquettes : `ux/maquettes/history.html`, `ux/maquettes/conflict-resolver.html` (montre encore `·` : la maquette est amendée, ne pas la modifier).
- Contraste existant à étendre pour CA-18 : `src/lib/styles/contrast.test.ts` (calcul sur `tokens.css`) et `e2e/contrast.spec.ts` (quatre combinaisons, lignes sélectionnées, `ConflictResolver`).
- Tests existants qui assertent les lettres ou `aria-label` de statut et à adapter : `src/lib/components/CommitDetail.test.ts`, `WorkingChanges.test.ts`, `ResetHardDialog.test.ts`, `src/lib/screens/History.test.ts`, `e2e/working-changes.spec.ts`, `e2e/diff-view.spec.ts`, `e2e/conflict-resolver.spec.ts`, `e2e/reset.spec.ts` (Grep « M », « added », `.status`, `.mark`).
- Report ciblant S-72 dans les fiches existantes : aucun.

## Interface à vérifier
- **Écrans et états** : `History` : `CommitDetail` d'un commit aux fichiers modifiés, ajoutés, supprimés, renommés ; `WorkingChanges` aux fichiers Unstaged et Staged (modifié, ajouté, supprimé, renommé, non suivi, conflit de Pop) ; ligne sélectionnée et non sélectionnée. `DiffView` : modes commit, travail et indexé, fichier de chaque statut. `ResetHardDialog` avec 3 fichiers modifiés. `ConflictResolver` : groupes Conflicted, Resolved, Auto-merged. Infobulle au survol de chaque icône. Les quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non.
- **Tailles d'écran** : 1500×900 (portable au bureau, plein écran) ; 1920×1080 (second écran dédié à la maison, plein écran) ; 1280×720 (minimum de fenêtre, `stack.md`)
- **Adresse** : `http://localhost:1421` (lancé par `pnpm dev:web`, port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-24 → `CommitDetail` : un fichier de chaque statut affiche l'icône de 16 px, aucune lettre M / A / D / R, infobulle « Modified », « Added », « Deleted », « Renamed »
- [ ] explorer-l-historique CA-42 → `DiffView` en mode commit : icône et infobulle en tête, changent avec le statut du fichier
- [ ] preparer-un-commit CA-3 → `WorkingChanges` : six statuts, icône et infobulle (dont « Untracked » et « Conflict »), aucune lettre, Unstaged et Staged
- [ ] preparer-un-commit CA-31 → `DiffView` en mode travail et indexé : icône et infobulle, y compris « Untracked »
- [ ] revenir-en-arriere CA-13 → `ResetHardDialog` : la liste des fichiers montre l'icône de statut et le chemin, aucune lettre
- [ ] resoudre-les-conflits CA-1 → `ConflictResolver` : ⚠, ✓ et l'icône de statut des fichiers Auto-merged, infobulles « Conflict », « Resolved », « Modified »…, aucune marque `!` ni `·` ; test Rust : `ConflictEntry` d'un fichier fusionné automatiquement porte son statut (modifié, ajouté, supprimé, renommé)
- [ ] choisir-l-apparence CA-18 → contraste 3:1 de chaque icône sur le fond de sa ligne, sélectionnée ou non, dans les quatre combinaisons, Halo coché ou non (unitaire sur les tokens, e2e sur les écrans)

## Hors périmètre
- `ux.md`, `ux/`, les specs, `stack.md` : ne pas les modifier (la maquette `conflict-resolver.html` est déjà amendée côté spec).
- Lueur Halo sur les icônes, cadre de sélection du graphe, nœud WIP, `RefLabel` et cible ◎ (S-73, S-74, S-75).
- Tout autre usage d'icône (icônes de boutons, `RefLabel`, `ThemeSwitch`).
- Statut des fichiers dans `InteractiveRebase` ou d'autres écrans non cités.
- Nouvelle dépendance : aucune (Lucide est déjà installé).

## Documentation à mettre à jour
- `README.md` : les lignes 56, 57, 79, 81 et 138 décrivent encore des lettres de statut (« M / A », « lettre ») : les remplacer par les icônes (crayon, +, −, →, ?, ⚠, ✓) et leurs infobulles dans `CommitDetail`, `WorkingChanges`, `DiffView`, `ResetHardDialog`, `ConflictResolver`.
- `.env.example` : aucune (à jour).
- Rattrapage : aucun constaté.

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm e2e`, `pnpm lint`, `pnpm format:check`, `pnpm audit:deps`, `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-72` ; branche `story/S-72` ; base `main`
- Fichier d'environnement local : `.env.local` (créneau 1) : `OCTOGIT_PORT=1421`, `OCTOGIT_DATA_DIR=.dev-data/slot-1`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe

## Décisions de l'humain
### Après la revue 1
- Renommages (→ « Renamed ») non détectés dans `CommitDetail`, `DiffView`, `WorkingChanges` : traité d'office comme « à décider » (changement de périmètre / de contrat, demande une story de détection via `/ksm:plan`). La story continue sans ce point : écart accepté provisoirement, → ne s'affiche que dans `ConflictResolver`. (d'office)
- S-72.1 : décidé par l'humain le 27/11/2026 : option b, planifier une story de détection des renommages dans `CommitDetail`, `DiffView` et `WorkingChanges` via `/ksm:plan`.
- Problèmes 1 et 2 (statut `Untracked` absent du cœur, tests par cast) : traiter (d'office), passage 2.
- `refs.spec.ts` CA-24 (assertion d'avant clic cassée, icônes jamais exécutées) : traiter (d'office), passage 2.

### Après la revue 2
- Mineur README.md:57 (« comptés comme ajoutés » obsolète) : traiter (d'office), passage 3.
- Discard d'un fichier `git add -N` : texte « will be lost » au lieu de « will be deleted » : pris en compte (pour information).

## Journal
- Référence : `cde262fb41db6c8634ffd06e7a1d85eac27cf0e1` (git merge-base main HEAD, worktree)

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : FileStatusIcon, 5 écrans, ConflictEntry.status ; tests, lint, format, audit, build verts ; e2e 627/628 (refs.spec.ts:181 instable) | — |
| 1 | reviewer (opus) | 2 bloquants : `Untracked` jamais produit (non suivi rendu `Added`), tests du ? par cast ; refs CA-24 cassé | à corriger |
| 2 | dev | terminé : ChangeStatus::Untracked (cœur, vue, bindings), casts retirés, refs CA-24 réparé ; tests, lint, build verts ; e2e touchés 57/57 | — |
| 2 | reviewer (opus) | 1 mineur (README.md:57) | validé |
| 3 | dev | terminé : README.md:57 corrigé ; format:check vert | — |
| 3 | reviewer | mineur levé, aucun problème | validé |

Plan : détection des renommages dans `CommitDetail`, `DiffView` et `WorkingChanges` (icône → de CA-24, CA-42, CA-3, CA-31) : renvoi vers `/ksm:plan`.
