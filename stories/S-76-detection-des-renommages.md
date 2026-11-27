# Story S-76 : Détection des renommages

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-76-detection-des-renommages.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-76 (tranche valeur 17 bis)
- Critères couverts : `specs/explorer-l-historique.md` CA-24, CA-42 (renommé) ; `specs/preparer-un-commit.md` CA-3, CA-31 (renommé)
- Jobs servis : J-2, J-4
- Revue renforcée : oui (architecture : `ChangeStatus` / `ChangeStatusView` gagne `Renamed` et les vues de fichier portent l'ancien chemin, changement d'un contrat existant)

## Objectif
Détecter les renommages (seuil de similarité par défaut de Git, 50 %) dans `CommitDetail` (commit par rapport au premier parent), `DiffView` (modes commit, travail et indexé : diff de l'ancien chemin vers le nouveau, un seul fichier dans la liste) et `WorkingChanges` (renommages indexés seulement, comme `git status` : un déplacement non indexé reste − et ?), avec le nouveau chemin seul affiché, pour que l'icône → « Renamed » de S-72 s'y affiche au lieu de − puis +.

## Critères d'acceptation
Textes recopiés des specs ; la part « renommé » est ce que cette story livre (S-72 a livré les autres icônes).
- **explorer-l-historique CA-24** (modifié le 26/11/2026) : Étant donné un graphe affiché, quand je clique sur un commit, alors `CommitDetail` s'affiche à droite avec son message, son auteur, sa date, son SHA, l'état signé ou non signé, et la liste de ses fichiers modifiés ; devant chaque nom de fichier, une icône de 16 px porte son statut, sans aucune lettre M / A / D : crayon (modifié), + (ajouté), − (supprimé), → (renommé) ; au survol de l'icône, une infobulle affiche le nom du statut (« Modified », « Added », « Deleted », « Renamed ») ; les icônes ? (non suivi) et ⚠ (conflit) sont celles de `ux/ecrans/communs.md`.
- **explorer-l-historique CA-42** (ajouté le 26/11/2026) : Étant donné `DiffView` en mode commit ouvert sur un fichier modifié, alors devant le nom du fichier, en tête de `DiffView`, l'icône de statut de CA-24 (crayon) s'affiche, sans lettre, et son survol affiche l'infobulle « Modified » ; quand je passe à un fichier ajouté, supprimé ou renommé (CA-27), alors l'icône et l'infobulle deviennent celles de ce statut (+ « Added », − « Deleted », → « Renamed »).
- **preparer-un-commit CA-3** (modifié le 26/11/2026) : Étant donné `WorkingChanges`, alors les fichiers sont répartis en « Unstaged · n » et « Staged · n », chacun avec son chemin précédé d'une icône de 16 px qui porte son statut, sans aucune lettre M / A / D : crayon `warning` (modifié), + `success` (ajouté), − `danger` (supprimé), → (renommé), ? (non suivi), ⚠ (conflit) ; au survol de l'icône, une infobulle affiche le nom du statut (« Modified », « Added », « Deleted », « Renamed », « Untracked », « Conflict »).
- **preparer-un-commit CA-31** (ajouté le 26/11/2026) : Étant donné `DiffView` ouvert depuis `WorkingChanges` sur un fichier modifié (mode travail, CA-6, ou indexé, CA-24), alors devant le nom du fichier, en tête de `DiffView`, l'icône de statut de CA-3 (crayon) s'affiche, sans lettre, et son survol affiche l'infobulle « Modified » ; quand je passe à un fichier ajouté, supprimé, renommé ou non suivi (CA-9), alors l'icône et l'infobulle deviennent celles de ce statut (+ « Added », − « Deleted », → « Renamed », ? « Untracked »).

Précisions du plan (périmètre de la story) : seuil 50 % ; `CommitDetail` et `DiffView` en mode commit comparent au premier parent ; un renommage n'apparaît qu'une fois dans la liste, sous son nouveau chemin ; `WorkingChanges` ne détecte que les renommages indexés (un déplacement non indexé reste − Unstaged et ? Unstaged).

## Décisions de l'humain
### Fiche (27/11/2026)
1. Unstage / Discard d'une ligne renommée de `WorkingChanges` : 1a, ils agissent sur l'ancien et le nouveau chemin ensemble (décision de l'humain du 27/11/2026)
2. Unstage hunk / Unstage selected lines dans `DiffView` indexé sur un renommage : 2a, désactivés pour un renommage, seul Unstage file reste (décision de l'humain du 27/11/2026)

### Après la revue 1 (27/11/2026)
- Bloquant 1 (`reset_hard_loss` rend un renommage) : corriger au passage 2.
- Mineur 2 (test Rust du refus d'`unstage_lines` sur renommage) : traiter (d'office), passage 2.
- Mineur 3 (`#[specta(optional)]` sur `FileChangeView.old_path`) : traiter (d'office), passage 2.
- À décider : renommage pur en `DiffView` indexé affiche « No more changes in this file » (état non décrit par `ux.md`) : 1a, conserver l'affichage actuel (décision de l'humain du 27/11/2026).
- Appariement différent gix / `git diff-index -M` sur contenus supprimés identiques : pris en compte (pour information).

### Après la revue 2 (27/11/2026)
- Mineur 1 (scission `_Serialize` / `_Deserialize` des bindings) : non traité (d'office). `dev` a essayé `#[specta(optional)]`, `#[serde(default, skip_serializing_if)]` et aucun attribut : la scission vient du `Deserialize` de `FileChangeView`, que `WorkingTreeView` et `ResetLossView` dérivent aussi. La lever demande de retirer `Deserialize` de toute la chaîne, hors fiche. Les deux variantes sont identiques : 2a, conserver (décision de l'humain du 27/11/2026).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test et dépôts d'exemple) ; `pnpm tauri dev` pour l'application
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (à relancer : `ChangeStatusView` et `FileChangeView` / `FileDiffView` changent), jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (seule source des couleurs)
- Conventions : types Tauri générés par `tauri-specta` (source de vérité : Rust) ; `snake_case` en Rust, `camelCase` en TypeScript ; crates `git` sans Tauri ; interface en anglais ; CSS natif, couleurs par tokens ; jamais d'information portée par la couleur seule ; icônes Lucide, déjà posées par `FileStatusIcon`

## Contexte technique
- Cœur Rust, `crates/git/src/lib.rs` : `enum ChangeStatus` (l. ~148 : `Modified`, `Added`, `Deleted`, `Untracked`, `Conflicted`) à étendre de `Renamed` ; `FileChange { path, status }` (l. ~159) doit porter l'ancien chemin d'un renommage (par ex. `old_path: Option<String>`) ; `read_commit_detail` (l. ~403) construit `files` par `diff_trees` (l. ~472) et `whole` (l. ~515), sans détection de renommage (doc de `CommitDetailInfo.files` l. 178 à corriger). Faire la détection sur la liste des fichiers : apparier suppressions et ajouts à 50 % de similarité (rewrites de `gix`, ou `git diff-tree -M --name-status -z` comme `crates/git/src/conflict.rs` l. ~310 qui lit déjà `--name-status -M -z` par le binaire `git`). Pas de nouvelle dépendance : `gix` est en `0.90` avec `blob-diff`. Tests inline de `lib.rs` (l. ~900 à 1050).
- `crates/git/src/diff.rs` : `read_file_diff(path, id, file)` (l. 45) lit `file` aux deux côtés du commit par `blob_at` ; pour un nouveau chemin renommé, l'ancien côté doit venir de l'ancien chemin. `read_working_diff(path, file, staged)` (l. 194) et `working_sides` (l. 173) : en mode indexé, si `file` est absent de `HEAD` et qu'un renommage est détecté vers lui, le côté « avant » est l'ancien chemin dans `HEAD`, statut `Renamed`. Mode travail (non indexé) : pas de détection, un non suivi reste `Untracked`. `FileDiff` expose l'ancien chemin.
- `crates/git/src/working_tree.rs` : `read_working_tree` (l. 42) désactive la détection (`index_worktree_rewrites(None)`, `tree_index_track_renames(Disabled)`, `Item::IndexWorktree(Rewrite)` ignoré l. 92, `TreeIndex` l. 93 à 101). Activer la détection sur l'index contre `HEAD` seulement (renommages indexés, seuil par défaut) ; garder `index_worktree_rewrites(None)` (un déplacement non indexé reste − et ?). Le chemin ancien disparaît de `staged`, le nouveau porte `Renamed`. Mettre à jour le commentaire de la l. 40 à 41.
- Vues Tauri : `src-tauri/src/detail.rs` (`ChangeStatusView` l. 10 à 18 : ajouter `Renamed` ; `FileChangeView` l. 22 ; `commit_detail` l. 61 à 66 et `file_diff_view` l. 124 à 130 : `match` exhaustifs à compléter ; `FileDiffView` l. 95 : ajouter l'ancien chemin) et `src-tauri/src/working_tree.rs` (l. 39, `match` du statut). `src/lib/bindings.ts` regénéré par `pnpm gen:bindings`.
- Autres sites du `ChangeStatus` cœur à vérifier après l'ajout du variant : `crates/git/src/reset.rs` l. 108 (filtre `Added | Untracked`), `crates/git/src/stash.rs` (l. 85), `crates/git/src/stage.rs`. Lancer `cargo test --workspace --no-run` pour trouver tous les `match` et tests concernés. Opérations par chemin : `stage_file`, `unstage_file` (l. 54, 61), `stage_lines`, `unstage_lines` (l. 78, 83), `discard_file` (l. 190) : voir questions 1 et 2.
- Interface : `src/lib/components/FileStatusIcon.svelte` (S-72 : prend le statut, porte déjà → « Renamed » pour `ConflictResolver` ; l'étendre si `ChangeStatusView` n'est pas encore accepté), `CommitDetail.svelte`, `WorkingChanges.svelte` (ne rien changer au rendu si le statut `renamed` passe par `FileStatusIcon`), `src/lib/screens/DiffView.svelte` (l. 287 à 288 : icône et chemin en tête ; navigation fichier précédent / suivant et « File i / n » sur la liste déjà dédupliquée). Afficher le nouveau chemin seul, pas « ancien → nouveau ».
- Écrans de `ux.md` : `History` (`CommitDetail`, `WorkingChanges`), `DiffView` ; section « Statut de fichier » de `ux/ecrans/communs.md` ; « Direction visuelle » (puces « Icônes » et « Statut des fichiers »). Maquettes : `ux/maquettes/history.html`. Aucun changement visuel : l'icône → existe, contraste déjà couvert par `src/lib/styles/contrast.test.ts` et `e2e/contrast.spec.ts` (S-72).
- Tests existants à compléter : `crates/git/tests/working_tree.rs`, `crates/git/tests/stage.rs`, tests inline de `crates/git/src/lib.rs` ; `src/lib/components/CommitDetail.test.ts`, `WorkingChanges.test.ts`, `src/lib/screens/DiffView.test.ts`, `DiffViewWorking.test.ts` ; `e2e/diff-view.spec.ts`, `e2e/working-changes.spec.ts` (Grep « Renamed », « added »).
- Report ciblant S-76 dans les fiches existantes : S-72 (« S-72.1 », décision du 27/11/2026, option b : story de détection des renommages dans `CommitDetail`, `DiffView` et `WorkingChanges`) ; c'est cette story.

## Interface à vérifier
- **Écrans et états** : `History` : `CommitDetail` d'un commit qui renomme un fichier (contenu identique, et modifié à plus de 50 % de similarité, et sous 50 % : − puis +) ; `WorkingChanges` avec un renommage indexé (`git mv`, un seul → « Renamed » dans Staged), un déplacement non indexé (− Unstaged et ? Unstaged) ; `DiffView` : modes commit, travail et indexé sur un renommage (icône → et infobulle « Renamed », nouveau chemin seul, « File i / n » sans doublon). Ligne sélectionnée et non sélectionnée.
- **Tailles d'écran** : 1500×900 (portable au bureau, plein écran) ; 1920×1080 (second écran dédié à la maison, plein écran) ; 1280×720 (minimum de fenêtre, `stack.md`)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web`, port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-24 → Rust : `read_commit_detail` sur un commit qui renomme un fichier (contenu identique, puis modifié à plus de 50 %) rend une seule entrée `Renamed` au nouveau chemin avec l'ancien chemin ; sous 50 %, une suppression et un ajout ; merge comparé au premier parent ; Vitest `CommitDetail` : icône → et infobulle « Renamed », nouveau chemin seul
- [ ] explorer-l-historique CA-42 → Rust : `read_file_diff` du nouveau chemin d'un renommage diffe l'ancien contenu vers le nouveau (statut `Renamed`, renommage pur : aucune ligne modifiée) ; Vitest `DiffView` mode commit : icône → et « Renamed » en tête, passage au fichier suivant sans doublon
- [ ] preparer-un-commit CA-3 → Rust : `read_working_tree` après `git mv` indexé rend `Renamed` dans `staged` (ancien chemin absent), et un déplacement non indexé reste `Deleted` + `Untracked` dans `unstaged` ; Vitest `WorkingChanges` : icône → et « Renamed » dans Staged
- [ ] preparer-un-commit CA-31 → Rust : `read_working_diff` en mode indexé sur un renommage rend `Renamed` et le diff de l'ancien vers le nouveau ; mode travail sur un déplacement non indexé : `Untracked` inchangé ; Vitest `DiffView` modes travail et indexé ; e2e `diff-view.spec.ts` / `working-changes.spec.ts` sur un dépôt avec un renommage

## Hors périmètre
- `ux.md`, `ux/`, les specs, `stack.md` : ne pas les modifier.
- Détection des copies, réglage du seuil de similarité, détection de renommage dans `ResetHardDialog`, `ConflictResolver` (déjà fait en S-72), `InteractiveRebase` ou tout autre écran.
- Détection d'un renommage non indexé (déplacement d'un fichier suivi, non indexé) : reste − et ?, comme `git status`.
- Dépendance nouvelle : aucune. Tout changement de style ou d'icône (S-72 les a livrés).

## Documentation à mettre à jour
- `README.md` : retirer « renommages non détectés » des lignes 59 (`CommitDetail`) et 79 (`DiffView` en mode commit), et décrire la détection de renommage (seuil de similarité par défaut de Git, nouveau chemin seul, indexés seulement dans `WorkingChanges`). Chercher « renomm » ailleurs dans le fichier.
- `.env.example` : aucune.
- Rattrapage : aucun constaté (lignes de S-72 déjà passées aux icônes).

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm e2e`, `pnpm lint`, `pnpm format:check`, `pnpm audit:deps`, `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `24be5ed`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 19 fichiers, tests/lint/build verts ; détection par le binaire `git` (`crates/git/src/rename.rs`) | — |
| 1 | reviewer | 1 bloquant (`ResetHardDialog` affiche un renommage, hors périmètre), 2 mineurs, 1 à décider | à corriger (`stories/S-76-revue-1.md`) |
| 2 | dev | terminé : bloquant 1 levé, test du refus d'`unstage_lines` ; mineur 3 non atteint (cause : `Deserialize` de `FileChangeView`) | — |
| 2 | reviewer | 1 mineur (scission `_Serialize` / `_Deserialize` des bindings) | validé (`stories/S-76-revue-2.md`) |
