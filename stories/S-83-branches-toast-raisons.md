# Story S-83 : Branches : refus et erreurs en `Toast`, raisons des contrôles désactivés en infobulle, aucun `Toast` de succès

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-83-branches-toast-raisons.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-83 (tranche valeur 19) : « Branches : checkout refusé en `Toast` sans « Details » ; raisons des entrées désactivées du `RefContextMenu` et du sélecteur de branche en infobulle sur entrée atténuée ; erreurs de Git en `Toast` avec « Details » ; aucun `Toast` de succès. Évolution de S-44, S-50, S-51, S-53 »
- Critères couverts : `specs/gerer-les-branches.md` CA-6, CA-13, CA-20, CA-22, CA-25
- Jobs servis : J-16
- Revue renforcée : non

## Objectif
Faire émettre aux gestes de branche (checkout, création, Rename, « Delete local », « Delete from origin ») leurs refus et erreurs de Git en `Toast` (sans « Details » pour le refus d'Octogit, avec pour la sortie brute de Git), sans aucun `Toast` de succès, et montrer les raisons « Operation in progress. » et « Current branch cannot be deleted. » en infobulle au survol et au focus clavier sur des contrôles atténués (entrées du `RefContextMenu`, sélecteur de branche, boutons de `CommitDetail`), sans texte ajouté dans le contrôle.

## Critères d'acceptation
- **gerer-les-branches CA-6** (modifié le 28/11/2026) : Étant donné des modifications non commitées qu'un checkout écraserait, quand je le lance par n'importe quel geste, y compris via « Create branch here », alors il est refusé et un `Toast` affiche « Commit or stash your changes before switching branches. », sans lien « Details » (message d'Octogit, aucune commande Git lancée ; décision de l'humain du 28/11/2026) ; il porte un bouton de fermeture, il est encore affiché 12 s après son apparition et ne disparaît que par ce bouton (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place dans la `Toolbar`, le graphe ou le panneau de droite. Aucune branche n'est créée ni déplacée, la branche courante, l'index et l'arbre de travail ne changent pas.
- **gerer-les-branches CA-13** (modifié le 28/11/2026) : Étant donné le menu de la branche courante, alors « Delete local » est désactivé : l'entrée est atténuée, sans texte ajouté, et au survol et au focus clavier de l'entrée, une infobulle donne la raison « Current branch cannot be deleted. » (décision de l'humain du 28/11/2026) ; ni clic ni raccourci ne le lance.
- **gerer-les-branches CA-20** (modifié le 28/11/2026) : Étant donné un merge, un rebase, un cherry-pick ou un revert en cours, y compris lancé depuis le terminal, alors le checkout (tous gestes), Branch, « Create branch here », Rename, « Delete local » et « Delete from origin » sont désactivés avec la raison « Operation in progress. ». Cette raison s'affiche en infobulle au survol et au focus clavier : du bouton Branch de la `Toolbar`, du sélecteur de branche de la `Toolbar`, des boutons Checkout et « Create branch here » de `CommitDetail`, et de chaque entrée concernée du `RefContextMenu` (Checkout, « Create branch here », Rename, « Delete local », « Delete from origin »), atténuée sans texte ajouté (décision de l'humain du 28/11/2026). Aucune ligne de message n'apparaît dans un bouton, une entrée ou sous la `Toolbar` ; ni clic, ni double-clic, ni raccourci ne les lance ; ils redeviennent actifs à la fin de l'opération.
- **gerer-les-branches CA-22** (modifié le 28/11/2026) : Étant donné un checkout, une création, un Rename, un « Delete local » ou un « Delete from origin » refusé par Git pour une autre raison (dont `origin` injoignable), alors un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; il porte un bouton de fermeture, il est encore affiché 12 s après son apparition et ne disparaît que par ce bouton (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place dans la `Toolbar`, le graphe, `BranchSidebar` ou `CommitDetail`. Rien n'a changé, ni en local ni sur `origin`.
- **gerer-les-branches CA-25** (ajouté le 28/11/2026) : Étant donné un checkout (CA-1 à CA-5, CA-7, CA-21), une création (CA-8, CA-9), un Rename (CA-12), un « Delete local » (CA-14 à CA-16) ou un « Delete from origin » (CA-18) réussi, alors aucun `Toast` n'apparaît : le résultat se lit dans le graphe et `BranchSidebar` (décision de l'humain du 28/11/2026). Étant donné la saisie en ligne avec un nom pris ou invalide (CA-10), alors le message s'affiche sous le champ et aucun `Toast` n'apparaît. Étant donné « Delete local » d'une branche non fusionnée (CA-15, CA-16), « Delete from origin » (CA-17) ou le checkout d'une `origin/…` dont la locale diffère (CA-21), alors la confirmation s'ouvre avec ses boutons, sans `Toast` à sa place ; après Cancel ou Échap, aucun `Toast` n'apparaît.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici si aucun code Rust ne change)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; aucun changement de contrat attendu)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres à chaque composant Svelte ; composants au nom exact de `ux.md` ; icônes Lucide (`@lucide/svelte/icons/<nom>`, trait 1,8 px) ; raison d'un contrôle désactivé : `aria-disabled` (jamais `disabled`, le focus clavier reste sur le contrôle) et infobulle `role="tooltip"` écrite à la main, au survol et au focus, aucune bibliothèque d'infobulles ; `Toast` écrit à la main (S-77), aucune bibliothèque ; interface en anglais ; `camelCase` en TypeScript ; tout au clavier, focus visible, texte ≥ 12 px.

## Contexte technique
- Dépendances : S-77 (`Toast`, `emit({ variant: "simple" | "error", text, details? })` de `src/lib/toasts.svelte.ts`, fiche `stories/S-77-composant-toast-commun.md`) ; S-78 et S-80 déjà livrées (infobulle `role="tooltip"` de `ActionSquare.svelte`, `emitGitError` dans `App.svelte`). Aucun point « reporter vers S-83 » dans les fiches existantes.
- Specs : `specs/gerer-les-branches.md` (validée le 28/11/2026). Comportement commun du `Toast` (durées, pile, « Details », « Dismiss all ») : `specs/suivre-les-resultats.md`, livré par S-77, ne pas le réécrire.
- UX : `ux/ecrans/history.md` (« Entrées de `RefContextMenu` », « Messages », « Désactivées, avec raison ») ; `ux/ecrans/communs.md` (`Toolbar`, `Toast`) ; maquette `ux/maquettes/history.html`, section 4 (menus, état opération en cours) et section 9 (« Disabled with reason (tooltip on hover / focus) », `Toast` d'erreur « Commit or stash… »). La spec signale deux écarts de la maquette et de `history.md` (Details retiré du `Toast` du checkout refusé ; raisons en infobulle et non dans l'entrée) : la spec prime. « Direction visuelle » de `ux.md` : rayon 7 px, tokens existants.
- `src/App.svelte` :
  - `checkout(name, choice)` (~1507) : l'échec (`checkoutNotice = { path, text: result.error }`, ~1521) devient `emitGitError(result.error)` (`splitGitError` : « Commit or stash your changes before switching branches. » n'a pas de saut de ligne, donc pas de « Details » ; une erreur de Git avec sortie brute en a un). Même remplacement dans `createBranch` (~1696, couvre « Create branch here » refusé par CA-6), `writeBranches` (~1734, Rename, « Delete local » direct, « Delete from origin »), `askDeleteBranch` (~1782, lecture du plan) et `askDeleteRemoteBranch` (~1889). Les `checkoutNotice = null` de ces fonctions disparaissent avec eux seulement si plus rien d'autre n'écrit `checkoutNotice` dans le même geste.
  - Ne pas toucher : `checkoutNotice` pour merge, rebase (`integrate`), stash, reset, cherry-pick, revert, rebase interactif et tags (`askDeleteTag`), qui restent en place jusqu'à S-84, S-85, S-86 ; l'attribut `checkoutNotice` de `History` et son `<p class="error">` restent. `integrateFromMenu` appelle `checkout` : son refus passe donc aussi en `Toast`, c'est voulu.
  - Aucun `Toast` de succès : vérifier qu'aucun succès de checkout, création, Rename ou suppression n'émet (CA-25). `deleteRemoteBlocked` (refus d'identité de « Delete from origin », ~1883 et ligne d'entrée du menu) ne change pas : sa forme est `gerer-les-branches` CA-19, traitée en S-91.
  - Un seul `Toast` par résultat ; pas de `Toast` pour une confirmation (`checkoutConfirm`, `deleteConfirm`, `remoteDeleteConfirm`) ni pour un message de saisie en ligne (`branchInput`, `checkBranchName`).
- `src/lib/components/RefContextMenu.svelte` : type `Entry` (ligne ~196, `disabled?: string`) et rendu (~507 à 518) affichent la raison en `<span class="reason">` dans l'entrée. Pour les entrées de ce parcours (Checkout, « Create branch here », Rename, « Delete local », « Delete from origin » avec `operationBlocked`, et « Delete local » de la branche courante), l'entrée devient atténuée (`aria-disabled="true"`, classe atténuée) sans `<span class="reason">`, et une infobulle `role="tooltip"` (même patron que `ActionSquare.svelte`, `aria-describedby`, au survol et au focus) donne la raison. Prévoir un moyen simple de distinguer « raison en infobulle » de « raison dans l'entrée » (par exemple un champ `tip` de `Entry`), car les entrées Merge, Rebase, Cherry-pick, Revert, Reset, Interactive rebase, Push tag et « Delete from origin » bloqué par l'identité gardent leur forme actuelle jusqu'à S-84, S-85, S-86, S-91 ; la forme commune doit pouvoir être reprise par ces stories. Un clic ou Entrée sur l'entrée atténuée ne lance rien (`runEntry`). Le menu est positionné en `style="left/top"` : l'infobulle ne doit pas être rognée.
- `src/lib/components/Toolbar.svelte` : le déclencheur du sélecteur de branche (~117 à 131) utilise `disabled={operationBlocked}` et `title` : passer à `aria-disabled`, garder le focus, infobulle `role="tooltip"` « Operation in progress. » au survol et au focus ; `click` sans effet quand bloqué (le bouton Branch est déjà fait par S-78 via `ActionSquare` : le vérifier seulement).
- `src/lib/components/CommitDetail.svelte` : boutons Checkout (~218) et « Create branch here » (~251) avec `disabled={operationBlocked}` et `title` : passer à `aria-disabled`, infobulle `role="tooltip"` « Operation in progress. » ; Cherry-pick et Revert (`pickOff`, `pickTitle`) ne changent pas (S-85). Le menu de choix de branche (`chooser`) ne s'ouvre pas quand bloqué.
- Infobulle partagée : si l'infobulle de `ActionSquare.svelte` s'extrait proprement en un petit composant ou une action réutilisable (déjà copiée à la main dans `ThemeSwitch.svelte` et `CommitGraph.svelte`), le faire ; sinon la répéter, sans toucher aux autres composants que ceux ci-dessus.
- `src/lib/screens/History.svelte` : ne reçoit rien de nouveau ; vérifier qu'aucune ligne de message de ce parcours n'y reste (la `checkoutNotice` des autres gestes y reste).
- Tests existants à adapter : `src/lib/components/RefContextMenuBranch.test.ts`, `RefContextMenuRemote.test.ts`, `RefContextMenuOperation.test.ts`, `RefContextMenu.test.ts`, `CommitDetail.test.ts`, `OperationBlocked.test.ts`, `src/lib/components/Toolbar*.test.ts` (s'il existe), `src/lib/screens/History.test.ts`, `src/App.busy.test.ts` ; e2e `e2e/checkout.spec.ts`, `branch.spec.ts`, `branch-manage.spec.ts`, `branch-remote-delete.spec.ts`, `operation-guard.spec.ts`, `git-errors.spec.ts`, `keyboard.spec.ts` (sélecteurs : texte `.reason`, `.error` de `History`, `title`, `disabled`), `e2e/helpers.ts`.
- Fixtures : `fixtures/` des dépôts de `checkout.spec.ts` (modifications non commitées incompatibles) et `?fake_ssh_mode=offline` de `src/web-bridge.ts` pour `origin` injoignable (README, « Fetch automatique »).

## Interface à vérifier
- **Écrans et états** : `History` : checkout refusé par des modifications non commitées (double-clic, sélecteur, clic droit, « Create branch here ») → `Toast` d'erreur sans « Details », encore là après 12 s ; checkout, création, Rename, « Delete local », « Delete from origin » refusés par Git (`origin` injoignable) → `Toast` d'erreur avec « Details » ; succès de chaque geste sans `Toast` ; saisie en ligne avec nom pris ou invalide (message sous le champ, aucun `Toast`) ; confirmations de « Delete local », « Delete from origin » et du checkout d'une `origin/…` (aucun `Toast`, même après Cancel) ; menu de la branche courante : « Delete local » atténué avec infobulle « Current branch cannot be deleted. » ; opération en cours : Checkout, « Create branch here », Rename, « Delete local », « Delete from origin » atténués avec infobulle « Operation in progress. », sélecteur de branche, bouton Branch, boutons Checkout et « Create branch here » de `CommitDetail` ; infobulle au survol et au focus clavier ; Neon et Kraken, sombre et clair.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] gerer-les-branches CA-6 → e2e `checkout.spec.ts` : modifications non commitées incompatibles, checkout par double-clic, sélecteur, clic droit et « Create branch here » : `Toast` « Commit or stash your changes before switching branches. » sans « Details », encore là après 12 s, aucune ligne de message dans la `Toolbar`, le graphe ni `CommitDetail`, branche, index et arbre inchangés
- [ ] gerer-les-branches CA-13 → `RefContextMenuBranch.test.ts` : « Delete local » de la branche courante `aria-disabled`, sans texte de raison dans l'entrée, infobulle « Current branch cannot be deleted. » au survol et au focus, un clic ne lance rien
- [ ] gerer-les-branches CA-20 → `RefContextMenuOperation.test.ts`, `CommitDetail.test.ts`, `Toolbar` (test du sélecteur) : avec `operationBlocked`, entrées Checkout, « Create branch here », Rename, « Delete local », « Delete from origin », boutons de `CommitDetail` et sélecteur `aria-disabled` (pas `disabled`), infobulle « Operation in progress. » au survol et au focus, aucun texte de raison dans le contrôle, aucun callback appelé ; e2e `operation-guard.spec.ts` : opération lancée au terminal, mêmes contrôles atténués, actifs à la fin
- [ ] gerer-les-branches CA-22 → e2e `git-errors.spec.ts` : checkout, création, Rename, « Delete local », « Delete from origin » refusés par Git (dont `origin` injoignable) : `Toast` d'erreur d'une ligne, « Details » avec la sortie brute, encore là après 12 s, aucune ligne de message ailleurs, rien changé en local ni sur `origin`
- [ ] gerer-les-branches CA-25 → e2e `checkout.spec.ts`, `branch.spec.ts`, `branch-manage.spec.ts`, `branch-remote-delete.spec.ts` : après chaque geste réussi, aucun `Toast` ; nom pris ou invalide : message sous le champ, aucun `Toast` ; confirmations ouvertes, puis Cancel ou Échap : aucun `Toast`

## Hors périmètre
- Le composant `Toast`, sa pile, ses durées, « Dismiss all » (S-77) ; les carrés de la `Toolbar` et l'infobulle du bouton Branch (S-78).
- `gerer-les-branches` CA-19 (refus d'identité de « Delete from origin » au clic, entrée active) : S-91. `deleteRemoteBlocked` et la forme actuelle de cette entrée ne changent pas.
- Merge, rebase, cherry-pick, revert, reset, rebase interactif, conflits, stash, tags (`checkoutNotice` reste pour eux : S-84, S-85, S-86, S-87) ; les autres raisons d'entrées désactivées du `RefContextMenu` (« No current branch. », « Merge commits cannot be cherry-picked or reverted. », « Root commit cannot be rebased. », raison d'identité de Merge/Rebase/Push tag) ; boutons Cherry-pick et Revert de `CommitDetail`.
- Fetch automatique, `FetchStatus`, lecture du dépôt (S-81) ; Commit, Stash, Pop (S-82).
- Commandes, événements et contrats Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, specs, maquettes.
- Messages de la saisie en ligne (CA-10) et confirmations : inchangés.

## Documentation à mettre à jour
- `README.md` : sections sur les branches (checkout, création, Rename, suppression) et les erreurs de Git : refus et erreurs en `Toast` (avec « Details » pour la sortie brute de Git, sans pour « Commit or stash your changes before switching branches. »), aucun `Toast` de succès, raisons des contrôles désactivés (« Operation in progress. », « Current branch cannot be deleted. ») en infobulle sur contrôle atténué.
- Rattrapage : vérifier que le README reflète S-77 à S-82 (`Toast`, carrés de la `Toolbar`, Push unique) ; tout retard constaté s'ajoute ici.
- `.env.example` : aucune (variables inchangées, à vérifier à jour).

## Terminé quand
- [ ] Tests, lint et build passent (`pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `9d7e39b`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; tests, lint, build verts ; e2e 699/700 (profiles CA-15 instable, passe seul) | — |
| 1 | reviewer | `stories/S-83-revue-1.md` : 4 bloquants (largeur des entrées de menu, tests CA-6, CA-22, CA-25 incomplets), 2 mineurs | à corriger |
| 2 | dev | terminé ; tests, lint, build, e2e (706) verts ; CA-22 « origin injoignable » instable une fois | — |
| 2 | reviewer | `stories/S-83-revue-2.md` : 1 bloquant (test « Delete from origin » instable, viewport non fixé) ; bloquants 1, 2, 4 et mineurs 5, 6 levés | à corriger |
| 3 | dev | terminé ; viewport déjà fixé (1500x900) ; test « origin injoignable » 10/10, fichier 12/12 ; tests, lint, build verts | — |
| 3 | reviewer | `stories/S-83-revue-3.md` : aucun problème ; bloquant de la revue 2 levé | validé |

### Après la revue 3
- Pour information : `RefContextMenu` sans repli dans la fenêtre (déjà consigné) ; pris en compte (pour information).

### Après la revue 2
- Pour information : `RefContextMenu` sans repli dans la fenêtre à 720 px de haut, défaut préexistant ; pris en compte (pour information), repris dans « Pour toi ».

### Après la revue 1
- Mineur 5 (README, phrases contradictoires) : traiter (d'office), passage 2.
- Mineur 6 (`operation-guard.spec.ts:150`, boucle muette) : traiter (d'office), passage 2.
- Pour information : forme `tip` commune pour S-84, S-85, S-86, S-91 ; pris en compte (pour information).
