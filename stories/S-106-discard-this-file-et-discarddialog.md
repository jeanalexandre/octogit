# Story S-106 : « Discard this file » et `DiscardDialog` (groupes Unstaged et Staged)

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-106-discard-this-file-et-discarddialog.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-106 (tranche valeur 27)
- Critères couverts : `preparer-un-commit` CA-25, CA-26, CA-39, CA-42 (`specs/preparer-un-commit.md`)
- Jobs servis : J-2
- Revue renforcée : non

## Objectif
Un clic droit sur tout fichier de `WorkingChanges`, indexé ou non, propose la seule entrée « Discard this file » qui ouvre `DiscardDialog` (Cancel au focus, Échap, Discard `danger`, « This cannot be undone. ») ; pour un fichier du groupe Staged, l'index et l'arbre de travail reviennent à `HEAD`.

## Critères d'acceptation
- **preparer-un-commit CA-25** (modifié le 08/12/2026) : Étant donné un clic droit sur un fichier suivi du groupe Unstaged (ex. `git/command.rs`, aussi présent dans Staged), alors le menu propose « Discard this file » ; quand je le choisis, alors `DiscardDialog` s'ouvre avec « Discard command.rs? », « Unstaged changes will be lost. This cannot be undone. », Cancel, qui a le focus, et Discard (`danger`). Après Discard, ses modifications non indexées disparaissent de l'arbre de travail et de `git diff`, et sa partie indexée reste (`git diff --cached` inchangé) ; après Cancel ou Échap, rien ne change. Pendant une opération en cours, l'entrée suit CA-40.
- **preparer-un-commit CA-26** (modifié le 08/12/2026) : Étant donné un clic droit sur un fichier non suivi (ex. `lib/ProfileBadge.svelte`), quand je choisis « Discard this file », alors `DiscardDialog` affiche « Discard ProfileBadge.svelte? », « ProfileBadge.svelte will be deleted. This cannot be undone. », Cancel, qui a le focus, et Discard (`danger`) ; après Discard, le fichier n'existe plus sur le disque ni dans `WorkingChanges` ; après Cancel ou Échap, rien ne change. Pendant une opération en cours, l'entrée suit CA-40.
- **preparer-un-commit CA-39** (ajouté le 08/12/2026) : Étant donné un clic droit sur un fichier du groupe Staged, alors le menu propose « Discard this file », seule entrée, sans « Unstage ». Étant donné `git/command.rs` modifié, indexé, puis modifié de nouveau sans être indexé, quand je choisis « Discard this file » sur sa ligne de Staged, alors `DiscardDialog` affiche « Discard command.rs? », « Staged and unstaged changes will be lost. This cannot be undone. », Cancel, qui a le focus, et Discard (`danger`) ; après Discard, son contenu sur le disque est celui de `HEAD`, il n'apparaît ni dans `git diff` ni dans `git diff --cached`, il disparaît des deux groupes, et les autres fichiers de `WorkingChanges` sont inchangés. Étant donné un fichier ajouté à l'index (ex. `lib/Toast.svelte`, absent de `HEAD`), alors le dialogue affiche « Discard Toast.svelte? » et « Toast.svelte will be deleted. This cannot be undone. » ; après Discard, il n'existe plus sur le disque ni dans `WorkingChanges`. Après Cancel ou Échap, rien ne change.
- **preparer-un-commit CA-42** (ajouté le 08/12/2026) : Étant donné `src/a.ts` déplacé en `src/b.ts`, indexé et affiché en une seule ligne `src/b.ts` → « Renamed » dans Staged (CA-3), quand je choisis « Discard this file » sur cette ligne, alors `DiscardDialog` affiche « Discard b.ts? », « The rename and its changes will be lost. This cannot be undone. », Cancel, qui a le focus, et Discard (`danger`) ; après Discard, `src/b.ts` n'existe plus sur le disque, `src/a.ts` y est revenu avec son contenu de `HEAD`, aucun des deux chemins n'apparaît dans `git status --porcelain` ni dans `WorkingChanges`, et les autres fichiers sont inchangés. Étant donné un fichier suivi supprimé du disque puis indexé (− « Deleted » dans Staged), quand je choisis « Discard this file », alors le dialogue affiche « Staged and unstaged changes will be lost. This cannot be undone. » ; après Discard, le fichier est revenu sur le disque avec son contenu de `HEAD` et disparaît de `WorkingChanges`. Après Cancel ou Échap, rien ne change.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test avec les vraies commandes du crate `app`, dépôts d'exemple dans un dossier temporaire) ; `pnpm tauri dev` n'est pas isolé (port 1420), aucune preuve de revue ne l'utilise
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; à régénérer si la signature de la commande change)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : `git` (binaire, sous-processus) pour toute écriture, `gix` pour la lecture, dans le crate `git` ; `src-tauri` sans logique (commandes typées `tauri-specta`) ; `snake_case` en Rust, `camelCase` en TypeScript, composants en `PascalCase` au nom de `ux.md` ; interface en anglais ; CSS natif, styles propres au composant ; icônes Lucide (trait 1,8 px, 16 px) ; tout au clavier, focus visible, texte 12 px au moins, jamais la couleur seule ; aucune nouvelle dépendance ; commandes Git du Discard fixées par `stack.md` : `git restore --source=HEAD --staged --worktree` pour un fichier Staged, `git rm --cached` puis suppression du fichier dans un dépôt sans commit

## Contexte technique
- Dépend de S-31 (fait) : le geste « Discard changes » existe déjà pour les fichiers non indexés et non suivis ; cette story le renomme, l'étend au groupe Staged et refait le texte de `DiscardDialog`.
- Rust, crate `git` : `crates/git/src/stage.rs`, `discard_file(path, file) -> Result<WorkingTree, GitError>` (aujourd'hui : `git restore --worktree` si le fichier a une entrée d'index, sinon `git clean`) ; exporté par `crates/git/src/lib.rs`. Ajouter le cas Staged (indiqué par un paramètre, ex. `staged: bool`, ou fonction voisine ; noms libres) : fichier présent dans `HEAD` → `git restore --source=HEAD --staged --worktree -- <fichier>` ; fichier ajouté (absent de `HEAD`) → retiré de l'index et supprimé du disque ; renommage indexé (`FileChange { path, status: Renamed, old_path }` dans `lib.rs`) → restaurer les deux chemins (le nouveau disparaît, l'ancien revient depuis `HEAD`) ; fichier supprimé puis indexé → revient du `HEAD` ; dépôt sans commit (pas de `HEAD`) → `git rm --cached` puis suppression du fichier. Valider le chemin avec `check_file`, rendre l'état relu par `done(path)`. Le Discard du groupe Unstaged ne change pas (modifications non indexées seulement, non suivi supprimé).
- Tests Rust : `crates/git/tests/stage.rs` (modèle : `preparer_un_commit_ca_25_discard_restores_a_tracked_file_and_keeps_its_staged_part`, aide `changes`).
- Tauri : `src-tauri/src/commands.rs` (`discard_file`, l.605), `src-tauri/src/working_tree.rs` (`discard_file`, l.105 ; `FileChangeView` porte `status` et, pour un renommé, l'ancien chemin à vérifier), enregistrement dans `src-tauri/src/lib.rs` ; `src/lib/bindings.ts` régénéré.
- Interface :
  - `src/lib/components/WorkingChanges.svelte` : le clic droit, la touche menu et Maj+F10 n'agissent aujourd'hui que pour `id === "unstaged"` (l.277-286) ; les ouvrir aussi pour le groupe `staged`, avec le groupe et le statut du fichier.
  - `src/lib/components/RefContextMenu.svelte` : menu de type `file` (l.316-319), libellé « Discard changes » à passer à « Discard this file », seule entrée, sans « Unstage ». `ondiscard(file, untracked)` doit porter aussi le groupe et le statut. Tests : `src/lib/components/RefContextMenuFile.test.ts`.
  - `src/App.svelte` : `discardDialog` (l.393), `openFileMenu` (l.401, `refMenu` de kind `file`), `discardFile` (l.414, appelle `commands.discardFile`), rendu l.2722 et rappel l.2802.
  - `src/lib/components/DiscardDialog.svelte` : aujourd'hui titre « Discard changes to {name}? », « The unstaged changes of {file} will be lost. », prop `untracked`. À remplacer par « Discard {name}? » et la phrase selon le cas, suivie de « This cannot be undone. » : « Unstaged changes will be lost. » (fichier suivi du groupe Unstaged) ; « {name} will be deleted. » (non suivi, ou ajouté à l'index) ; « Staged and unstaged changes will be lost. » (fichier suivi du groupe Staged, modifié ou supprimé) ; « The rename and its changes will be lost. » (renommé). Conserver : Cancel au focus, Échap, piège de Tab, `restoreFocus`, bouton `danger`, état `busy`. Tests : `src/lib/components/DiscardDialog.test.ts`. Le bouton reste « Discard » (la variante « Discard all » est celle de S-107).
- Erreur de Git : comportement existant gardé (dialogue fermé puis `Toast` d'erreur par `emitGitError`, `preparer-un-commit` CA-33), test existant dans `src/App.busy.test.ts` l.840 (libellé « Discard changes » à passer à « Discard this file »).
- Libellés à aligner dans les tests existants : `e2e/stage-lines.spec.ts` (l.211-266, helper `discardMenu`, entrée « Discard changes », bouton « Discard ») et `e2e/keyboard.spec.ts` (l.1225-1257, entrée « Discard changes »).
- Hors de cette story, ne pas toucher : `ProfileSettings.svelte` (son « Discard changes to profile … ? » est un autre dialogue).
- Maquette et UX : `ux/ecrans/dialogues.md` (composant `DiscardDialog`, variantes fichier), `ux/ecrans/history.md` (section « Discard », lignes 39-45 : « Fichier du groupe Unstaged » et « Fichier du groupe Staged »), `ux/maquettes/history.html` (`DiscardDialog — staged file`, `DiscardDialog — untracked file`, note sur le clic droit, l.902-935). Direction visuelle (`ux.md`) : SF Mono 12 px pour code et chemins, icônes Lucide, rayons 7 px, couleurs par les seuls tokens, AA dans les deux thèmes.
- Texte du dialogue pour un fichier Staged simplement modifié (sans modification non indexée) : la spec ne le donne pas ; utiliser « Staged and unstaged changes will be lost. » comme pour le fichier supprimé (CA-42), le retour à `HEAD` perd les deux parties.
- Fixtures : `fixtures/stage.sh` (`both.txt` indexé puis modifié, `lib/ProfileBadge.svelte` non suivi, `staged.txt`) et `fixtures/rename.sh` ; il manque un fichier ajouté à l'index (`lib/Toast.svelte`), un renommage indexé (`src/a.ts` → `src/b.ts`) et un fichier suivi supprimé puis indexé : étendre `fixtures/stage.sh` en vérifiant les tests qui le comptent (`e2e/stage-lines.spec.ts`, `e2e/diff-view.spec.ts`), ou ajouter une fixture dans `fixtures/` avec `fixtures/lib.sh`.
- Hors de cette story mais voisin : S-107 réutilise `DiscardDialog` pour « Discard all » et gère la désactivation pendant une opération en cours (CA-40) ; ne pas l'anticiper.

## Interface à vérifier
- **Écrans et états** : `History` avec `WorkingChanges` : clic droit sur un fichier de Unstaged (suivi, présent aussi dans Staged), sur un fichier non suivi, sur un fichier de Staged (modifié puis modifié de nouveau, ajouté, renommé, supprimé), menu à la seule entrée « Discard this file » · `DiscardDialog` pour chacun de ces cas, Cancel au focus, confirmé puis annulé (Cancel et Échap) · `WorkingChanges` après chaque Discard
- **Tailles d'écran** : 1500×900 (portable en plein écran), 1920×1080 (second écran)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web` ; port du créneau dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] preparer-un-commit CA-25 → composant `DiscardDialog` (« Discard command.rs? », « Unstaged changes will be lost. », « This cannot be undone. », focus sur Cancel, Échap) ; composant `RefContextMenu` (entrée « Discard this file ») ; e2e : fichier du groupe Unstaged, partie indexée gardée (`git diff --cached` inchangé), Cancel ne change rien
- [ ] preparer-un-commit CA-26 → composant `DiscardDialog` (« ProfileBadge.svelte will be deleted. ») ; e2e : fichier non suivi supprimé du disque et de `WorkingChanges`, Cancel ne change rien
- [ ] preparer-un-commit CA-39 → test Rust : fichier modifié, indexé, modifié de nouveau, Discard Staged : contenu de `HEAD`, absent de `git diff` et de `git diff --cached`, autres fichiers inchangés ; fichier ajouté à l'index supprimé du disque ; dépôt sans commit (`git rm --cached` puis suppression) ; test composant : menu d'un fichier Staged à la seule entrée « Discard this file » ; e2e : textes « Staged and unstaged changes will be lost. » et « Toast.svelte will be deleted. », disparition des deux groupes, Cancel et Échap
- [ ] preparer-un-commit CA-42 → test Rust : `src/a.ts` → `src/b.ts` indexé, après Discard `b.ts` absent, `a.ts` revenu, `git status --porcelain` vide de ces deux chemins ; fichier supprimé puis indexé revenu avec son contenu de `HEAD` ; e2e : « The rename and its changes will be lost. » et « Staged and unstaged changes will be lost. », Cancel et Échap

## Hors périmètre
- « Discard all » et son bouton d'en-tête, le décompte du dialogue, `git reset --hard` / `git clean -fd` (S-107).
- Désactivation de « Discard this file » pendant une opération en cours, infobulle « Operation in progress. » (`preparer-un-commit` CA-40, S-107) ; non-blocage par J-13 (CA-41, vérifié avec S-107).
- Undo d'un Discard (non-objectif), `Toast` de succès (aucun), `ProfileSettings.svelte`.
- `ux.md` et `ux/ecrans/dialogues.md` (alignement du texte « The rename and its changes will be lost. » reporté à la prochaine révision de `ux.md`).

## Documentation à mettre à jour
- README : puces qui décrivent Discard changes (l.85 et l.97 : « Discard changes » devient « Discard this file », seule entrée du menu, ouvert aussi sur le groupe Staged ; retour à `HEAD` d'un fichier Staged, ajouté supprimé, renommage annulé sur ses deux chemins ; textes de `DiscardDialog`) ; la puce des dialogues (l.47, liste de `DiscardDialog`) reste valable ; la fixture étendue ou ajoutée (l.97). La l.145 (« Discard changes to profile … ? ») est un autre dialogue, à laisser.
- `.env.example` : aucune (à jour : `OCTOGIT_DATA_DIR`, `OCTOGIT_SSH_DIR`, `OCTOGIT_PORT`, paramètres d'adresse de test).
- Rattrapage : aucun constaté.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint`, `pnpm lint:rs`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les e2e liés au diff par `pnpm e2e <fichier> [-g <nom>]` (`e2e/stage-lines.spec.ts`, `e2e/keyboard.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `0243ecd`   <!-- Noté par l'agent story-runner (non renseignée par /story) : HEAD avant le premier passage. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : tests, lint, lint:rs, format, build (tauri build relancé hors sandbox, dmg), 74 e2e liés verts ; écarts : fixture `fixtures/discard.sh` au lieu d'étendre `stage.sh`, paramètre `staged` à `discard_file` (permis par la fiche), signatures TS adaptées | — |
| 1 | reviewer | validé avec 2 mineurs (README.md:85 saut de ligne perdu ; libellés « Discard changes » restants dans commentaires/fixture/README:132), voir `S-106-revue-1.md` | validé |

| 2 | dev | terminé : 2 mineurs corrigés (README, libellés), qualité verte, 55 e2e liés verts | — |
| 2 | reviewer | validé, mineurs levés ; coquille d'espace dans un commentaire `stage.rs:1`, voir `S-106-revue-2.md` | validé |
| fin | story-runner | run de fin : `pnpm e2e` vert (sortie 0) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé depuis 0243ecd) | — |

## Décisions de l'humain
### Après la revue 1
- Mineur 1 (README saut de ligne) : traiter (d'office).
- Mineur 2 (libellés « Discard changes » restants, hors `ProfileSettings`) : traiter (d'office).
