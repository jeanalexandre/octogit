# Story S-84 : Merge et rebase : « Already up to date. » en `Toast` simple, refus et erreurs en `Toast`, « Operation in progress. » en infobulle, aucun `Toast` de succès

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-84-merge-rebase-toasts.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-84 (tranche valeur 19) : « Merge et rebase : « Already up to date. » en `Toast` simple, refus et erreurs en `Toast`, « Operation in progress. » en infobulle, aucun `Toast` de succès. Évolution de S-37, S-50, S-51, S-53 »
- Critères couverts : `specs/integrer-une-branche.md` CA-11, CA-12, CA-14, CA-15, CA-18
- Jobs servis : J-6
- Revue renforcée : non

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-84` ; branche `story/S-84` ; base `main` (c7e927d)
- Environnement local : `.env.local` du worktree, créneau 1 : `OCTOGIT_PORT=1421`, `OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-84/.dev-data/slot-1`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe ni `cd`

## Objectif
Faire émettre au merge et au rebase (menu `RefContextMenu`) un `Toast` simple pour « Already up to date. », un `Toast` d'erreur pour le refus de modifications non commitées (sans « Details ») et pour les erreurs de Git (avec « Details »), aucun `Toast` de succès, et montrer « Operation in progress. » en infobulle sur les entrées Merge et Rebase atténuées.

## Critères d'acceptation
- **integrer-une-branche CA-11** (modifié le 28/11/2026) : Étant donné une branche qui reçoit déjà à jour (`develop` déjà contenue dans `feature/profiles` pour un merge, ou `feature/profiles` déjà au-dessus de `develop` pour un rebase), quand je lance l'opération, alors un `Toast` simple affiche « Already up to date. », sans lien « Details », avec un bouton de fermeture, et disparaît seul comme un `Toast` simple de `specs/synchroniser.md` (CA-29) ; aucune ligne de message n'apparaît dans le graphe ou le panneau de droite. Aucun commit n'est créé ; branches, index et arbre de travail ne changent pas.
- **integrer-une-branche CA-12** (modifié le 28/11/2026, second amendement) : Étant donné un dépôt dont l'identité est conforme au profil et des modifications non commitées, indexées ou non, quand je lance un merge ou un rebase, alors il est refusé et un `Toast` affiche « Commit or stash your changes before merging. » (merge) ou « Commit or stash your changes before rebasing. » (rebase), sans lien « Details » (refus d'Octogit ; décision de l'humain du 28/11/2026, `specs/gerer-les-branches.md` CA-6) ; il porte un bouton de fermeture et reste affiché jusqu'à ce que je le ferme (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place. Aucun checkout n'a eu lieu ; branches, index et arbre de travail ne changent pas. Sur un dépôt non conforme ou « No profile », ce refus ne s'affiche pas : CA-19 s'applique (décision de l'humain du 28/11/2026).
- **integrer-une-branche CA-14** (modifié le 28/11/2026) : Étant donné un merge, un rebase, un cherry-pick ou un revert en cours, y compris lancé depuis le terminal, alors les entrées merge et rebase de `RefContextMenu` restent affichées, désactivées : chaque entrée est atténuée, sans texte ajouté, et au survol et au focus clavier de l'entrée, une infobulle donne la raison « Operation in progress. » (décision de l'humain du 28/11/2026, `specs/gerer-les-branches.md` CA-20) ; ni clic ni raccourci ne les lance.
- **integrer-une-branche CA-15** (modifié le 28/11/2026) : Étant donné un merge ou un rebase refusé par Git pour une autre raison (ex. fichier non suivi qui serait écrasé), alors un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; il porte un bouton de fermeture et reste affiché jusqu'à ce que je le ferme (comme `specs/synchroniser.md`, CA-29) ; aucune ligne de message n'apparaît à la place. Aucune opération ne reste en cours.
- **integrer-une-branche CA-18** (modifié le 28/11/2026, second amendement) : Étant donné un merge (CA-6, CA-7) ou un rebase (CA-4, CA-9) réussi, alors aucun `Toast` n'apparaît : le résultat se lit dans le graphe, avec le commit de merge ou les commits rejoués (décision de l'humain du 28/11/2026). Seuls « Already up to date. » (CA-11, `Toast` simple, puisque le graphe ne change pas), les refus (CA-12, CA-19) et les erreurs de Git (CA-15) affichent un `Toast` dans ce parcours ; un refus ou une erreur reste affiché jusqu'à fermeture.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici si aucun code Rust ne change)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; aucun changement de contrat attendu)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres à chaque composant Svelte ; composants au nom exact de `ux.md` ; raison d'un contrôle désactivé : `aria-disabled` (jamais `disabled`) et infobulle `role="tooltip"` écrite à la main, au survol et au focus, aucune bibliothèque ; `Toast` écrit à la main (S-77) ; interface en anglais ; `camelCase` en TypeScript ; tout au clavier, focus visible, texte ≥ 12 px.

## Contexte technique
- Dépendances : S-77 (`emit({ variant: "simple" | "error", text, details? })` de `src/lib/toasts.svelte.ts`) ; S-83 (forme « raison en infobulle » de `RefContextMenu`, par exemple un champ `tip` de `Entry`, et infobulle partagée éventuelle : fiche `stories/S-83-branches-toast-raisons.md`, à reprendre, pas à refaire). Aucun point « reporter vers S-84 » dans les fiches existantes.
- Specs : `specs/integrer-une-branche.md` (validée le 06/11/2026, révisée le 28/11/2026). `Toast` commun (durées, « Details ») : `specs/suivre-les-resultats.md`, livré par S-77.
- UX : `ux/ecrans/history.md` (« Entrées de `RefContextMenu` », « Messages »), `ux/ecrans/communs.md` (`Toast`) ; maquette `ux/maquettes/history.html` sections 4 et 9. Où la maquette ou `history.md` montre une raison dans l'entrée ou une ligne de message, la spec prime. « Direction visuelle » de `ux.md` : rayon 7 px, tokens existants.
- `src/App.svelte` :
  - `integrate(kind, source, receivingName)` (~1240) : le `catch` pose aujourd'hui `checkoutNotice = { path, text }` pour tout rejet de `runStash`. Le remplacer : si le texte est exactement « Already up to date. » (`crates/git/src/integrate.rs` ligne 178), `emit({ variant: "simple", text })` ; sinon `emitGitError(text)` (~864, `splitGitError` : « Commit or stash your changes before merging/rebasing. » n'a pas de saut de ligne donc pas de « Details » ; une erreur de Git avec sortie brute en a un). Texte non-chaîne : « The action failed. » en erreur. Le message « Commit or stash… » est produit par le cœur Rust (le vérifier par grep, ne pas le modifier si déjà conforme).
  - `runStash` (~1319) est partagé avec stash, reset, cherry-pick, revert : ne pas changer son contrat. `checkoutNotice = null` y reste.
  - `integrateFromMenu` (~1267) appelle `checkout` : son refus passe en `Toast` par S-83.
  - Aucun `Toast` de succès : vérifier qu'un merge ou rebase réussi, ou arrêté sur un conflit (`syncOperation`, `ConflictResolver`), n'émet rien (CA-18).
  - Ne pas toucher `checkoutNotice` pour stash, reset, cherry-pick, revert, rebase interactif, tags (S-85, S-86, S-87) ni l'attribut `checkoutNotice` de `History`.
- `src/lib/screens/History.svelte` (~924) : la ligne `<p class={checkoutNotice === "Already up to date." ? "notice" : "error"}>` gère encore « Already up to date. » : après cette story, plus aucun geste n'envoie ce texte (le retirer de la condition de style et le style `.notice` (~1068) s'ils deviennent inutiles).
- `src/lib/components/RefContextMenu.svelte` : `shownReason` (~200) donne « Operation in progress. » d'abord, sinon la raison d'identité, pour les entrées Merge (~311) et Rebase (~255, ~317) : l'entrée atténuée, sans `<span class="reason">`, avec l'infobulle `role="tooltip"` de S-83 (au survol et au focus) pour « Operation in progress. » ; la raison d'identité (« Identity does not match profile X. », « No profile. ») garde sa forme actuelle (CA-19, S-91/S-90). Les entrées cherry-pick, revert, reset, rebase interactif, push tag : inchangées. Un clic ou Entrée sur une entrée atténuée ne lance rien.
- `src/lib/integrate.ts` : `runIntegrate` (pas de changement attendu ; avec modifications non commitées, aucun checkout et le cœur refuse).
- Tests existants à adapter : `src/lib/components/RefContextMenuOperation.test.ts`, `RefContextMenu*.test.ts`, `src/lib/integrate.test.ts` (si touché), `src/lib/screens/History.test.ts`, `src/App.busy.test.ts` ; e2e `e2e/integrate.spec.ts`, `e2e/integrate-menu.spec.ts`, `e2e/dirty-refusal.spec.ts` (lignes ~127 et ~147 : `getByRole("alert")` à remplacer par le `Toast`), `e2e/operation-guard.spec.ts`, `e2e/git-errors.spec.ts`, `e2e/helpers.ts` (aide `toasts(page)` utilisée dans `e2e/pull.spec.ts`).
- Fixtures : dépôts de `e2e/integrate.spec.ts` (branche déjà à jour) et `e2e/dirty-refusal.spec.ts` (modifications non commitées) ; pour une erreur de Git avec sortie brute, un fichier non suivi qui serait écrasé (voir `e2e/git-errors.spec.ts`).

## Interface à vérifier
- **Écrans et états** : `History` : merge et rebase déjà à jour → `Toast` simple « Already up to date. » sans « Details », bouton de fermeture, disparaît seul ; modifications non commitées → `Toast` d'erreur « Commit or stash your changes before merging. » / « …rebasing. » sans « Details », encore là après 12 s et fermé par son bouton ; erreur de Git (fichier non suivi écrasé) → `Toast` d'erreur avec « Details » ; merge et rebase réussis, et arrêtés sur un conflit : aucun `Toast` ; opération en cours (y compris lancée au terminal) → entrées Merge et Rebase de `RefContextMenu` atténuées, sans texte, infobulle « Operation in progress. » au survol et au focus clavier ; Neon et Kraken, sombre et clair.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] integrer-une-branche CA-11 → e2e `integrate.spec.ts` et `integrate-menu.spec.ts` : merge et rebase déjà à jour : `Toast` simple « Already up to date. », pas de « Details », bouton de fermeture, disparaît seul, aucune ligne de message dans le graphe ni le panneau, aucun commit créé
- [ ] integrer-une-branche CA-12 → e2e `dirty-refusal.spec.ts` : `Toast` « Commit or stash your changes before merging. » / « …rebasing. » sans « Details », encore là après 12 s, aucun `role="alert"` de `History`, aucun checkout, branches, index et arbre inchangés
- [ ] integrer-une-branche CA-14 → `RefContextMenuOperation.test.ts` : avec `operationBlocked`, entrées Merge et Rebase `aria-disabled`, sans texte de raison, infobulle « Operation in progress. » au survol et au focus, aucun callback appelé ; e2e `operation-guard.spec.ts` : opération lancée au terminal, mêmes entrées atténuées
- [ ] integrer-une-branche CA-15 → e2e `git-errors.spec.ts` ou `integrate.spec.ts` : merge et rebase refusés par Git (fichier non suivi écrasé) : `Toast` d'erreur d'une ligne, « Details » avec la sortie brute, reste affiché, aucune opération en cours
- [ ] integrer-une-branche CA-18 → e2e `integrate.spec.ts` : merge et rebase réussis : aucun `Toast`, le graphe montre le commit de merge ou les commits rejoués ; un conflit : `ConflictResolver`, aucun `Toast`

## Hors périmètre
- Le composant `Toast` (S-77) ; l'infobulle et la forme « raison en infobulle » de `RefContextMenu` (S-83, à reprendre) ; checkout, branches (S-83).
- Refus d'identité de merge et rebase (CA-19 : S-91) et raisons d'identité des entrées ; `checkoutNotice` des autres gestes (cherry-pick, revert, reset, rebase interactif, stash, tags : S-85, S-86, S-87) ; conflits (`ConflictResolver`).
- Commandes Tauri, `bindings.ts`, crates Rust (sauf correction d'un texte non conforme au CA-12), `ux.md`, `stack.md`, specs, maquettes.

## Documentation à mettre à jour
- `README.md` : section sur merge et rebase : « Already up to date. » en `Toast` simple, refus et erreurs de Git en `Toast` (« Details » pour la sortie brute, sans pour « Commit or stash your changes before merging/rebasing. »), aucun `Toast` de succès, « Operation in progress. » en infobulle sur entrée atténuée.
- Rattrapage : vérifier que le README reflète S-77 à S-83 ; tout retard constaté s'ajoute ici.
- `.env.example` : aucune (variables inchangées, à vérifier à jour).

## Terminé quand
- [ ] Tests, lint et build passent (`pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : merge et rebase en `Toast` (Already up to date. simple, refus et erreurs Git en erreur), infobulle « Operation in progress. », README ; tests, lint, build verts ; e2e 58 verts | — |
| 1 | reviewer | CA-11, CA-12, CA-14, CA-15, CA-18 couverts, aucun problème (`stories/S-84-revue-1.md`) | validé |
