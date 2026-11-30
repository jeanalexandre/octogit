# Story S-85 : Cherry-pick, revert, reset : refus et erreurs en `Toast`, raisons des contrôles désactivés en infobulle, aucun `Toast` de succès

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-85-revenir-en-arriere-toast-raisons.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-85 (tranche valeur 19) : « Cherry-pick, revert, reset : cherry-pick vide et refus en `Toast` sans « Details », erreurs avec « Details », raisons des entrées et boutons désactivés en infobulle, aucun `Toast` de succès. Évolution de S-33, S-50, S-51, S-52, S-53 »
- Critères couverts : `specs/revenir-en-arriere.md` CA-6, CA-7, CA-8, CA-9, CA-20, CA-21, CA-22
- Jobs servis : J-8, J-14
- Revue renforcée : non

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-85` ; branche `story/S-85` ; base `main` (efe3d60)
- Environnement local : `.env.local` du worktree, créneau 1 : `OCTOGIT_PORT=1421`, `OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-85/.dev-data/slot-1`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe ni `cd`

## Objectif
Faire émettre en `Toast` le cherry-pick vide, le refus pour modifications non commitées (sans « Details ») et les erreurs de Git (avec « Details ») du cherry-pick et du revert, sans aucun `Toast` de succès, et montrer en infobulle, sur contrôle atténué sans texte ajouté, les raisons « No current branch. », « Merge commits cannot be cherry-picked or reverted. » et « Operation in progress. » (Reset Soft, Mixed, Hard) des entrées du `RefContextMenu` et des boutons de `CommitDetail`.

## Critères d'acceptation
- **revenir-en-arriere CA-6** (modifié le 28/11/2026) : Étant donné un dépôt conforme à son profil et le commit `c41d8e0` dont les changements sont déjà tous présents sur `feature/profiles` courante, quand je choisis Cherry-pick, alors un `Toast` affiche « c41d8e0 brings no changes to feature/profiles. », sans lien « Details » (refus d'Octogit) ; il porte un bouton de fermeture et reste affiché jusqu'à ce que je le ferme (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place. Aucun commit n'est créé, aucune opération ne reste en cours (`git status`), branches, index et arbre de travail ne changent pas. Sur un dépôt non conforme ou « No profile », le refus d'identité de CA-18 s'affiche seul, à la place de ce `Toast`.
- **revenir-en-arriere CA-7** (modifié le 28/11/2026) : Étant donné un dépôt conforme à son profil et des modifications non commitées, indexées ou non, quand je lance un cherry-pick, alors il est refusé et un `Toast` affiche « Commit or stash your changes before cherry-picking. » ; quand je lance un revert, alors il est refusé et un `Toast` affiche « Commit or stash your changes before reverting. ». Ce `Toast` n'a pas de lien « Details » (refus d'Octogit ; décision de l'humain du 28/11/2026, `specs/gerer-les-branches.md` CA-6), porte un bouton de fermeture et reste affiché jusqu'à ce que je le ferme (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place. Branches, index et arbre de travail ne changent pas. Sur un dépôt non conforme ou « No profile », le refus d'identité de CA-18 s'affiche seul, à la place de ce `Toast`.
- **revenir-en-arriere CA-8** (modifié le 28/11/2026) : Étant donné un cherry-pick ou un revert refusé par Git pour une autre raison, alors un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; il porte un bouton de fermeture et reste affiché jusqu'à ce que je le ferme (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place. Aucune opération ne reste en cours.
- **revenir-en-arriere CA-9** (modifié le 28/11/2026) : Étant donné un dépôt en HEAD détachée, alors les entrées Cherry-pick, Revert et « Reset … to here › » du menu, et les boutons Cherry-pick et Revert de `CommitDetail`, restent affichés, désactivés : chacun est atténué, sans texte ajouté, et au survol et au focus clavier, une infobulle donne la raison « No current branch. » (décision de l'humain du 28/11/2026, `specs/gerer-les-branches.md` CA-13) ; ni clic ni raccourci ne les lance.
- **revenir-en-arriere CA-20** (modifié le 28/11/2026) : Étant donné un commit de merge, alors les entrées Cherry-pick et Revert du menu et les boutons Cherry-pick et Revert de `CommitDetail` restent affichés, désactivés : chacun est atténué, sans texte ajouté, et au survol et au focus clavier, une infobulle donne la raison « Merge commits cannot be cherry-picked or reverted. » (décision de l'humain du 28/11/2026) ; ni clic ni raccourci ne les lance ; le sous-menu Reset reste disponible.
- **revenir-en-arriere CA-21** (modifié le 28/11/2026) : Étant donné un merge, un rebase, un cherry-pick ou un revert en cours, y compris lancé depuis le terminal, alors Soft, Mixed et Hard restent affichés, désactivés : chacun est atténué, sans texte ajouté, et au survol et au focus clavier, une infobulle donne la raison « Operation in progress. » (décision de l'humain du 28/11/2026, `specs/gerer-les-branches.md` CA-20) ; ni clic ni raccourci ne les lance ; ils redeviennent actifs après Continue ou Abort (`specs/resoudre-les-conflits.md`, CA-8 à CA-11).
- **revenir-en-arriere CA-22** (ajouté le 28/11/2026, modifié le 28/11/2026) : Étant donné un cherry-pick (CA-2), un revert (CA-3) ou un reset Soft (CA-11), Mixed (CA-12) ou Hard (CA-14) réussi, alors aucun `Toast` n'apparaît : le résultat se lit dans le graphe, avec le nouveau commit sur la branche courante ou la branche déplacée (décision de l'humain du 28/11/2026). Étant donné l'ouverture de `ResetHardDialog` (CA-13), alors le dialogue s'ouvre avec ses boutons, sans `Toast` à sa place ; après Cancel ou Échap (CA-14), aucun `Toast` n'apparaît. Seuls le cherry-pick vide (CA-6), les refus pour modifications non commitées (CA-7), les refus pour identité non conforme ou « No profile » (CA-18) et les erreurs de Git (CA-8) affichent un `Toast` dans ce parcours ; chacun reste affiché jusqu'à fermeture, et seul celui de CA-8 porte « Details ».

## Décisions de l'humain
### Fiche
1. Erreur de Git d'un reset Soft ou Mixed : a) `Toast` d'erreur avec « Details », plus de ligne de message dans le parcours (réponse de l'humain)

### Après la revue 1
- Rendu Neon et Kraken (sombre et clair) non vérifié visuellement par le reviewer : pris en compte (pour information).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici si aucun code Rust ne change)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; aucun changement de contrat attendu)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres à chaque composant Svelte ; composants au nom exact de `ux.md` ; raison d'un contrôle désactivé : `aria-disabled` (jamais `disabled`, le focus clavier reste sur le contrôle) et infobulle `role="tooltip"` écrite à la main, au survol et au focus, aucune bibliothèque d'infobulles ; `Toast` écrit à la main (S-77), aucune bibliothèque ; interface en anglais ; `camelCase` en TypeScript ; tout au clavier, focus visible, texte ≥ 12 px.

## Contexte technique
- Dépendances : S-77 (`Toast`, `emit({ variant: "simple" | "error", text, details? })` de `src/lib/toasts.svelte.ts`) ; S-83 (fiche `stories/S-83-branches-toast-raisons.md`) : elle crée dans `RefContextMenu.svelte` la forme « raison en infobulle sur entrée atténuée » (par exemple un champ `tip` de `Entry`), l'infobulle partagée éventuelle et `emitGitError` appliqué à `App.svelte`. Reprendre cette forme telle qu'elle existe après S-83 ; ne pas en créer une seconde. `emitGitError` (`splitGitError` de `src/lib/gitError.ts`) : un message sans saut de ligne n'a pas de « Details », une erreur avec sortie brute en a un. Aucun point « reporter vers S-85 » dans les fiches existantes.
- Specs : `specs/revenir-en-arriere.md` (validée le 06/11/2026, révisée et validée le 28/11/2026). Comportement commun du `Toast` : `specs/suivre-les-resultats.md`, livré par S-77, ne pas le réécrire.
- UX : `ux/ecrans/history.md` (`CommitDetail`, « Entrées de `RefContextMenu` » › Commit, « Désactivées, avec raison », « Messages ») ; `ux/ecrans/communs.md` (`Toast`) ; `ux/ecrans/dialogues.md` (`ResetHardDialog`, non modifié) ; maquette `ux/maquettes/history.html`, sections 5 et 9. La spec signale des écarts de la maquette et de `history.md` : la spec prime. « Direction visuelle » de `ux.md` : tokens existants.
- `src/App.svelte` :
  - `pickFromTarget(commit, revert)` (~1418) : le `catch` (~1429) écrit `checkoutNotice = { path, text }` : le remplacer par `emitGitError(e)` (ou la forme équivalente d'après S-83) pour le cherry-pick vide, le refus « Commit or stash your changes before cherry-picking. » / « …reverting. » (sans « Details ») et les erreurs de Git (avec « Details »). Le conflit n'est pas un refus : inchangé. Les textes de refus viennent du cœur (`crates/git/src/cherry_pick.rs`, `src-tauri/src/working_tree.rs`) : ne pas les changer. Un refus d'identité qui passerait par ce `catch` s'affiche lui aussi en `Toast` ; sa forme et sa priorité sont en S-91.
  - `resetFromMenu` (~1375) : l'ouverture de `ResetHardDialog` et le succès n'émettent aucun `Toast` ; ne pas toucher aux erreurs de `resetHardDialog.error` (dans le dialogue). Le `catch` de Soft / Mixed (~1405, `checkoutNotice`) : voir « Décisions de l'humain » 1.
  - Ne pas toucher : `checkoutNotice` pour merge et rebase (`integrate`, S-84), stash (`stashFromMenu`, S-82), rebase interactif (S-86), tags. Vérifier qu'aucun succès de cherry-pick, revert ou reset n'émet de `Toast` (CA-22).
- `src/lib/components/RefContextMenu.svelte` : `pickReason` (~210) vaut `""` pendant une opération (Cherry-pick et Revert désactivés sans raison : inchangé, S-87), `NO_BRANCH_REASON` en HEAD détachée, `MERGE_REASON` pour un commit de merge, sinon la raison d'identité (`identityBlocked`). Pour `NO_BRANCH_REASON` et `MERGE_REASON` : l'entrée devient atténuée sans `<span class="reason">`, avec infobulle (forme de S-83). Les entrées Cherry-pick et Revert gardent la forme actuelle (raison dans l'entrée) pour la raison d'identité jusqu'à S-91. Déclencheur « Reset … to here › » (~519 à 535, `resetOff`, `NO_BRANCH_REASON`) : atténué sans texte, infobulle « No current branch. », ne s'ouvre pas. Sous-menu Soft / Mixed / Hard (~536 à 551, `operationBlocked`) : chaque mode atténué avec `aria-disabled`, sans `<span class="reason">`, infobulle « Operation in progress. » au survol et au focus ; `runReset` ne lance rien. Le menu est positionné en `style="left/top"` : l'infobulle ne doit pas être rognée, sous-menu compris. Le sous-menu Reset reste disponible pour un commit de merge (CA-20).
- `src/lib/components/CommitDetail.svelte` : `pickReason` (~78), `pickOff` (~87), `pickTitle` (~88), boutons Cherry-pick et Revert (~263 à 273, `disabled={pickOff}` et `title`). Pour « No current branch. » et « Merge commits cannot be cherry-picked or reverted. » : `aria-disabled`, infobulle `role="tooltip"` au survol et au focus, sans texte ajouté, clic sans effet. Pendant une opération et pour la raison d'identité : forme actuelle inchangée (S-87, S-91). Boutons Checkout et « Create branch here » : faits par S-83, ne pas y toucher.
- `src/lib/screens/History.svelte` : ne reçoit rien de nouveau ; vérifier qu'aucune ligne de message de ce parcours n'y reste (`checkoutNotice` reste pour les autres gestes).
- Tests existants à adapter (sélecteurs : texte `.reason`, `.error` de `History`, `title`, `disabled`) : `src/lib/components/RefContextMenuInapplicable.test.ts`, `RefContextMenuOperation.test.ts`, `RefContextMenu.test.ts`, `CommitDetail.test.ts`, `src/lib/screens/History.test.ts` ; e2e `e2e/cherry-pick.spec.ts`, `reset.spec.ts`, `dirty-refusal.spec.ts`, `inapplicable.spec.ts`, `operation-guard.spec.ts`, `git-errors.spec.ts`, `keyboard.spec.ts`, `e2e/helpers.ts`.
- Fixtures : dépôts de `e2e/cherry-pick.spec.ts`, `dirty-refusal.spec.ts` (modifications non commitées) et `inapplicable.spec.ts` (HEAD détachée, commit de merge, cherry-pick vide) ; une erreur de Git avec sortie brute pour CA-8 se provoque comme dans `e2e/git-errors.spec.ts`.

## Interface à vérifier
- **Écrans et états** : `History` : cherry-pick vide, cherry-pick et revert refusés par des modifications non commitées (`Toast` d'erreur sans « Details », encore là après 12 s, aucune ligne de message ailleurs) ; cherry-pick ou revert refusé par Git (`Toast` avec « Details ») ; succès de cherry-pick, revert, Soft, Mixed, Hard sans `Toast` ; `ResetHardDialog` ouvert, puis Cancel ou Échap, sans `Toast` ; HEAD détachée : Cherry-pick, Revert, « Reset … to here › » du menu et boutons de `CommitDetail` atténués avec infobulle « No current branch. » ; commit de merge : Cherry-pick et Revert atténués avec infobulle « Merge commits cannot be cherry-picked or reverted. », sous-menu Reset disponible ; opération en cours : Soft, Mixed, Hard atténués avec infobulle « Operation in progress. » ; infobulle au survol et au focus clavier ; Neon et Kraken, sombre et clair.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] revenir-en-arriere CA-6 → e2e `cherry-pick.spec.ts` : cherry-pick vide : `Toast` « <sha> brings no changes to <branche>. » sans « Details », encore là après 12 s, aucune ligne de message dans `History`, aucune opération en cours, dépôt inchangé
- [ ] revenir-en-arriere CA-7 → e2e `dirty-refusal.spec.ts` : modifications indexées ou non : `Toast` « Commit or stash your changes before cherry-picking. » puis « …before reverting. », sans « Details », encore là après 12 s, aucune ligne de message ailleurs, dépôt inchangé
- [ ] revenir-en-arriere CA-8 → e2e `git-errors.spec.ts` : cherry-pick et revert refusés par Git : `Toast` d'erreur d'une ligne, « Details » avec la sortie brute, encore là après 12 s, aucune opération ne reste en cours
- [ ] revenir-en-arriere CA-9 → `RefContextMenuInapplicable.test.ts`, `CommitDetail.test.ts` : HEAD détachée, Cherry-pick, Revert, « Reset … to here › » et boutons `aria-disabled`, sans texte de raison dans le contrôle, infobulle « No current branch. » au survol et au focus, aucun callback appelé ; e2e `inapplicable.spec.ts` au clavier
- [ ] revenir-en-arriere CA-20 → `RefContextMenuInapplicable.test.ts`, `CommitDetail.test.ts` : commit de merge, Cherry-pick et Revert `aria-disabled`, infobulle « Merge commits cannot be cherry-picked or reverted. », sous-menu Reset disponible ; e2e `inapplicable.spec.ts`
- [ ] revenir-en-arriere CA-21 → `RefContextMenuOperation.test.ts` : avec `operationBlocked`, Soft, Mixed, Hard `aria-disabled`, sans texte de raison, infobulle « Operation in progress. » au survol et au focus, aucun callback appelé ; e2e `operation-guard.spec.ts` : opération lancée au terminal, modes atténués, actifs après Continue ou Abort
- [ ] revenir-en-arriere CA-22 → e2e `cherry-pick.spec.ts`, `reset.spec.ts` : après cherry-pick, revert, Soft, Mixed, Hard réussis, aucun `Toast` ; `ResetHardDialog` ouvert, puis Cancel ou Échap : aucun `Toast`

## Hors périmètre
- Le composant `Toast` (S-77) ; la forme commune de l'entrée atténuée avec infobulle (S-83, à reprendre).
- Refus d'identité de Cherry-pick et Revert, entrées et boutons actifs, `Toast` unique et prioritaire (CA-18) : S-91 ; la raison d'identité garde sa forme actuelle.
- Cherry-pick et Revert désactivés pendant une opération en cours (sans raison affichée aujourd'hui) : S-87.
- Merge, rebase, rebase interactif, conflits, stash, tags, `checkoutNotice` de ces gestes (S-84, S-86, S-87, S-82).
- `PushButton` après un reset (S-80) ; `ResetHardDialog` (contenu, erreur dans le dialogue).
- Commandes, événements et contrats Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, specs, maquettes.

## Documentation à mettre à jour
- `README.md` : sections sur cherry-pick, revert et reset : refus et erreurs en `Toast` (sans « Details » pour le cherry-pick vide et le refus pour modifications non commitées, avec pour la sortie brute de Git), aucun `Toast` de succès, raisons « No current branch. », « Merge commits cannot be cherry-picked or reverted. » et « Operation in progress. » (Reset) en infobulle sur contrôle atténué.
- Rattrapage : vérifier que le README reflète S-77 à S-83 (`Toast`, carrés de la `Toolbar`, Push unique, infobulles) ; tout retard constaté s'ajoute ici.
- `.env.example` : aucune (variables inchangées, à vérifier à jour).

## Terminé quand
- [ ] Tests, lint et build passent (`pnpm lint:rs` ; `pnpm lint` ; `pnpm format:check` ; `pnpm test` ; `pnpm e2e` ; `pnpm audit:deps` ; `pnpm tauri build`)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `efe3d604189309dbcfd4cd533ef8cd8bec2a38f7`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 15 fichiers ; tests, lint, build et e2e liés verts ; écart : le `catch` de `resetFromMenu` est partagé, l'erreur d'aperçu de Hard et le refus « Operation in progress. » passent aussi en `Toast` d'erreur | — |
| 1 | reviewer | revue 1 : aucun problème, CA-6, 7, 8, 9, 20, 21, 22 couverts ; rendu Neon et Kraken non vérifié visuellement | validé |
| fin | run de fin | `pnpm e2e` complet vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié depuis la référence) | — |
