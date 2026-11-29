# Story S-82 : Préparer un commit : raisons en infobulle, refus et erreurs en `Toast`

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-82-preparer-un-commit-toasts.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-82 (tranche valeur 19) : « Préparer un commit : « Summary required » en infobulle de Commit et de « Amend <sha> », sans message sous Summary ; refus et erreurs de commit, amend, stash, pop, apply, drop, discard en `Toast` ; aucun `Toast` de succès. Évolution de S-15, S-68, S-31, S-32 »
- Critères couverts : `specs/preparer-un-commit.md` CA-22 (partie Summary, « No staged changes » et merge), CA-27, CA-33
- Jobs servis : J-2
- Revue renforcée : non

## Objectif
Les raisons « Summary required », « No staged changes » et « Merge in progress » de Commit et de « Amend <sha> » se lisent en infobulle sur un bouton atténué (plus de ligne de message), et les refus ou erreurs de Git d'un commit, d'un amend, d'un stash, d'un Pop, d'un Apply, d'un Drop et d'un Discard changes s'affichent en `Toast` d'erreur (S-77), sans aucun `Toast` de succès.

## Critères d'acceptation
- **preparer-un-commit CA-22** (modifié le 28/11/2026) : Étant donné des fichiers indexés et un résumé vide, alors Commit est désactivé et, au survol et au focus clavier du bouton, une infobulle donne la raison « Summary required » ; étant donné un résumé saisi et aucun fichier indexé, alors Commit est désactivé avec l'infobulle « No staged changes » ; étant donné un merge en cours (`specs/resoudre-les-conflits.md`, CA-21), alors l'infobulle donne « Merge in progress » ; étant donné un dépôt non conforme au profil Work ou « No profile » (`specs/proteger-l-identite.md`, CA-15 et CA-13), alors Commit et Amend sont désactivés, atténués, et l'infobulle donne « Identity does not match profile Work. » ou « No profile », l'état bloqué restant affiché dans `WorkingChanges` et le Cmd+Entrée refusé suivant ces mêmes critères. Aucune ligne de message n'apparaît dans `WorkingChanges` pour les raisons « Summary required », « No staged changes » et « Merge in progress », ni sous le champ du résumé. Dans tous les cas, rien n'est indexé automatiquement. *(Cette story tient les raisons Summary, « No staged changes » et merge ; la partie identité est S-90.)*
- **preparer-un-commit CA-27** (modifié le 28/11/2026) : Étant donné un arbre propre et le dernier commit de la branche courante sélectionné (ex. `a3f9c21`), alors son `CommitDetail` porte Summary pré-rempli de la première ligne de son message et Description pré-remplie du reste, modifiables, et un bouton « Amend a3f9c21 » (⌘↵) désactivé ; aucun bouton Commit. Quand je modifie Summary ou Description, alors le bouton devient actif ; quand je rétablis le message d'origine à l'identique, alors il redevient désactivé ; quand Summary est vide, alors il est désactivé et, au survol et au focus clavier du bouton, une infobulle donne la raison « Summary required », sans ligne de message sous le bouton ni sous Summary (comme CA-22). Étant donné au moins un changement dans l'arbre de travail quand je sélectionne le dernier commit, alors son `CommitDetail` est en lecture seule, sans Summary, Description ni « Amend <sha> », et l'Amend passe par Amend last commit de `WorkingChanges` (CA-16, CA-23). Le `CommitDetail` d'un autre commit n'a jamais ces champs ni ce bouton.
- **preparer-un-commit CA-33** (ajouté le 28/11/2026) : Étant donné un commit, un amend, un stash, un Pop, un Apply, un Drop ou un Discard changes refusé par Git, alors un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; il porte un bouton de fermeture, il est encore affiché 12 s après son apparition et ne disparaît que par ce bouton (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place dans `WorkingChanges`, `CommitDetail` ou la `Toolbar`. Étant donné l'une de ces actions réussie, alors aucun `Toast` n'apparaît : le résultat se lit dans le graphe, `WorkingChanges` et `BranchSidebar` (décision de l'humain du 28/11/2026). Un conflit de Pop ou d'Apply n'est pas une erreur : il suit CA-21.

## Décisions de l'humain
### Fiche (2026-11-29)
1. Refus de Git d'un Drop ou d'un Discard changes : le dialogue de confirmation se ferme-t-il ? : a) il se ferme et le `Toast` d'erreur s'affiche (réponse de l'humain)

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici, aucun code Rust attendu)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact, aucun contrat Tauri ne change)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), aucune couleur nouvelle
- Conventions : composants Svelte au nom exact de `ux.md` ; `Toast` de S-77 écrit à la main, sans bibliothèque ; raison d'un contrôle désactivé : `aria-disabled` (jamais `disabled`, le focus clavier reste sur le contrôle) et infobulle `role="tooltip"` écrite à la main, au survol et au focus, aucune bibliothèque d'infobulles ; CSS natif ; noms en anglais, `camelCase` en TypeScript ; interface en anglais ; texte ≥ 12 px, jamais d'information par la couleur seule

## Contexte technique
- Spec : `specs/preparer-un-commit.md` (validée le 28/11/2026). Principe 7 de `ux.md` ; `ux/ecrans/history.md` (`WorkingChanges`, `CommitDetail`, `StashButtons`, « Messages ») et `ux/ecrans/communs.md` (`Toast`) ; maquette `ux/maquettes/history.html`, section 9 (« Disabled with reason (tooltip on hover / focus) », « Toast »). « Direction visuelle » de `ux.md`.
- Dépend de S-77 (livré) : `src/lib/toasts.svelte.ts`, `emit({ variant: "simple" | "error", text, details? })` ; couche `ToastLayer` déjà montée. Message d'une ligne et sortie brute : `splitGitError(text)` de `src/lib/gitError.ts` (comme `src/App.svelte` ~ligne 865 et ~1145). Ne jamais émettre de `Toast` simple ici.
- Infobulle : modèle à suivre, `src/lib/components/ActionSquare.svelte` (`aria-disabled`, `<span role="tooltip" class="tooltip">`, ~ligne 78) ; `StashButtons` a déjà ses infobulles « Nothing to stash. » et « No stash to pop. » (S-78, `History.svelte` ~lignes 793 à 796), ne pas les refaire. Un petit composant ou une action d'infobulle partagé est bienvenu si les deux boutons de cette story l'utilisent, sans toucher à `ActionSquare`.
- `src/lib/components/WorkingChanges.svelte` :
  - `reason` (lignes ~73 à 85 : « Merge in progress », identité, « No profile », « No staged changes », « Summary required ») : le bouton `.commit` (ligne ~200) passe de `disabled` à `aria-disabled` atténué avec l'infobulle de la raison ; un clic ou Cmd+Entrée sans effet tant que `reason !== null`. La ligne `<p class="reason">` (ligne ~209) disparaît pour « Summary required », « No staged changes » et « Merge in progress ». L'identité (`blocked`, « No profile ») : l'état bloqué reste tel quel, sa forme finale est S-90 ; garder la ligne « No profile » telle quelle, n'ajouter ici que l'infobulle commune.
  - `failure` (lignes ~63, ~142, ~213) : retirer l'affichage de l'échec de commit et d'amend (`oncommit` rejette avec le message de Git) ; le message saisi reste dans les champs. `failure` sert aussi `fix()` (Fix repository identity) et la lecture du dernier message (`toggleAmend`) : y toucher le moins possible, « Fix repository identity » est S-90.
- `src/lib/components/CommitDetail.svelte` : `reason` (~ligne 160) et `disabled` (~169) ; le bouton « Amend <sha> » : atténué avec infobulle « Summary required » (au survol et au focus), la ligne de raison sous le bouton disparaît pour Summary ; un message identique reste désactivé sans raison. `failure` de l'amend (~ligne 178) : plus de ligne, le `Toast` d'erreur la remplace. La ligne de raison d'identité, « Fix repository identity » et le Cmd+Entrée refusé par l'identité : S-90, ne pas y toucher.
- `src/App.svelte` :
  - `commit(summary, description, amend)` (~ligne 530) et `amendMessage(summary, description)` (~ligne 538) via `applyCommitted` (~ligne 545, `throw result.error`) : à l'échec, émettre `emit({ variant: "error", text: message, details })` (`splitGitError`) et rejeter encore, pour que les champs gardent le message saisi et ne se vident pas ; un succès n'émet rien.
  - `runStash` (~ligne 1319) : Stash, Pop, Apply, Drop. `stashFromMenu` (~ligne 1357) pose aujourd'hui un `checkoutNotice` (ligne près de l'en-tête) : le remplacer par le `Toast` d'erreur. `StashButtons.svelte` (`failure`, lignes ~37 à 143, `role="alert"`) : retirer cette ligne d'erreur et émettre le `Toast`. Drop confirmé : `runStash(... dropStash)` (~ligne 1489). « Operation in progress. » levé par `runStash` est un refus : `Toast` d'erreur sans « Details » (la garde est en pratique prévenue par l'infobulle, CA-34).
  - `discardFile()` (~ligne 414) : l'échec s'affiche aujourd'hui dans `DiscardDialog` (`discardDialog.error`) : le remplacer par le `Toast` d'erreur (voir la réponse à « À confirmer » 1) ; retirer la prop et l'affichage `error` du dialogue si plus utilisés.
  - Un conflit de Pop ou d'Apply n'est pas une erreur : aucun `Toast`, `ConflictResolver` prend le relais (code existant, ne pas le changer).
  - `checkoutNotice` reste pour les autres gestes (checkout, branches, merge, rebase : S-83 et suivantes) : ne retirer que le chemin des stashes (Apply, Pop de `stashFromMenu`).
- Tests existants à adapter : `src/lib/components/WorkingChanges.test.ts` (lignes ~42 à 58 et ~276 à 293 attendent le texte « Merge in progress », « Summary required », « No staged changes » dans le DOM), `CommitDetail.test.ts` (~ligne 396), `StashButtons.test.ts`, `src/App.busy.test.ts` ; e2e `e2e/commit.spec.ts` (~lignes 145 à 156), `e2e/amend-detail.spec.ts` (~ligne 66), `e2e/conflict-resolver.spec.ts` (~lignes 316 à 328 : « Merge in progress » en infobulle ; ligne 481 inchangée), `e2e/stash.spec.ts`, `e2e/working-changes.spec.ts`, `e2e/refs.spec.ts`, `e2e/toolbar.spec.ts` ; `e2e/helpers.ts` pour les sélecteurs. Fixtures : `fixtures/wip.sh <dossier>` (3 fichiers modifiés dont un indexé) ; pour un refus de Git, voir comment `e2e/git-errors.spec.ts` et `e2e/dirty-refusal.spec.ts` provoquent un échec (ex. hook `pre-commit` qui échoue, ou conflit au Pop).
- Reports des fiches antérieures : aucun point « reporter vers S-82 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `History` : `WorkingChanges` avec Commit désactivé et infobulle « Summary required » (survol et focus clavier), puis « No staged changes », sans ligne de message sous le bouton ni sous Summary ; Commit désactivé pendant un merge, infobulle « Merge in progress » ; `CommitDetail` du dernier commit sur arbre propre : « Amend <sha> » désactivé, infobulle « Summary required » avec Summary vidé, sans ligne ; `Toast` d'erreur (message d'une ligne, « Details » ouvert, encore là à 12 s, bouton de fermeture) pour un commit, un amend, un stash, un Pop, un Apply, un Drop et un Discard changes refusés ; réussite de chacun de ces gestes : aucun `Toast` ; conflit d'un Pop : `ConflictResolver`, aucun `Toast` ; les quatre combinaisons Neon / Kraken × sombre / clair pour l'infobulle et le `Toast`.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] preparer-un-commit CA-22 → Vitest `WorkingChanges.test.ts` : avec fichiers indexés et résumé vide, Commit `aria-disabled`, infobulle « Summary required » au survol et au focus, aucun `<p class="reason">` ni texte hors infobulle ; idem « No staged changes » et `merging` (« Merge in progress ») ; un clic et Cmd+Entrée ne lancent pas `oncommit` ; rien n'est indexé. E2E `commit.spec.ts` et `conflict-resolver.spec.ts` (CA-21) adaptés.
- [ ] preparer-un-commit CA-27 → Vitest `CommitDetail.test.ts` : Summary vidé, « Amend <sha> » `aria-disabled`, infobulle « Summary required » au survol et au focus, aucune ligne sous le bouton ni sous Summary ; message rétabli à l'identique : de nouveau désactivé ; e2e `amend-detail.spec.ts` adapté.
- [ ] preparer-un-commit CA-33 → Vitest (`App`, `WorkingChanges`, `CommitDetail`, `StashButtons`) : `commands.commit`, `amendMessage`, `stashChanges`, `popStash`, `applyStash`, `dropStash`, `discardFile` en échec émettent un `Toast` d'erreur avec « Details » (sortie brute), sans ligne d'erreur dans `WorkingChanges`, `CommitDetail`, `StashButtons` ni `Toolbar`, et le message saisi reste dans les champs ; un succès n'émet aucun `Toast`. E2E `stash.spec.ts` / `commit.spec.ts` (échec provoqué par le pont) : `Toast` encore affiché à 12 s, fermé seulement par son bouton ; succès sans `Toast`.

## Hors périmètre
- Le composant `Toast`, sa file, ses durées, « Dismiss all » (S-77) ; infobulles « Nothing to stash. » et « No stash to pop. » de Stash et Pop, carrés de la `Toolbar` (S-78).
- Identité : état bloqué de `WorkingChanges`, « Fix repository identity », « Identity does not match profile Work. » / « No profile » en infobulle et en `Toast`, ligne de raison d'identité sous « Amend <sha> », Cmd+Entrée refusé par l'identité (S-90, `preparer-un-commit` CA-22 partie identité et CA-29).
- Désactivation de Commit et d'Amend pendant un merge au-delà de la forme de leur raison, Stash et Pop désactivés pendant une opération, `Continue`, `Done`, `Abort` (S-87) ; ici, seule la forme « infobulle sans ligne » de « Merge in progress ».
- Autres émetteurs : branches, merge, rebase, conflits, clone, profils (S-83 à S-91) ; `checkoutNotice` pour ces gestes ; `ErrorDetails` ailleurs.
- Commandes, événements et contrats Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, specs.

## Documentation à mettre à jour
- `README.md` : sections de préparation du commit (« Summary required » et « No staged changes » : lignes ~61 et 62) : raison en infobulle sur Commit atténué, plus de ligne de message ; « Amend <sha> » de `CommitDetail` : idem ; Stash, Pop, Apply, Drop, Discard changes et commit refusés : `Toast` d'erreur avec « Details » (retirer « un refus de Git s'affiche en une ligne sous l'en-tête » pour les stashes, ligne ~83, et la mention de l'erreur dans `DiscardDialog`) ; aucun `Toast` de succès ; section « Erreurs de Git » (ligne ~127) alignée.
- Rattrapage : aucun retard constaté hors des lignes ci-dessus.
- `.env.example` : aucune (variables inchangées).

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés (`commit`, `amend-detail`, `stash`, `working-changes`, `conflict-resolver`, `refs`, `toolbar`)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `39f13f0`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 22 fichiers, tests, lint, build et e2e verts ; nouveau `ReasonTip.svelte`, `runStashGesture` | — |
| 1 | reviewer | `stories/S-82-revue-1.md` : aucun problème | validé |

### Décisions de l'humain › Après la revue 1
- Point « pour information » (captures Neon / Kraken en clair non vues) : pris en compte (pour information).
