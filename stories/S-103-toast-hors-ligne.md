# Story S-103 : `Toast` hors ligne pour les échecs réseau de fetch, pull et push

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-103-toast-hors-ligne.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-103 (tranche valeur 24), dépend de S-102
- Critères couverts : `specs/synchroniser.md` CA-20 ; `specs/explorer-l-historique.md` CA-5, CA-45, CA-47 (tous en évolution)
- Jobs servis : J-3, J-1
- Revue renforcée : oui (architecture : changement d'un contrat existant, les erreurs de `pull_repository` et `push_repository` passent de `String` à une vue typée `kind` `offline` / `failed`, et module commun du crate `git`)

## Objectif
Un échec de fetch, pull ou push faute de réseau s'affiche en `Toast` de type hors ligne (`warning`, réseau coupé), tout autre échec en `Toast` d'erreur : les marqueurs hors ligne sortent de `crates/git/src/fetch.rs` dans un module commun, Pull et Push rendent un `kind` `offline` / `failed`, et le fetch automatique garde un seul `Toast`, remplacé quand la cause de l'échec change.

## Critères d'acceptation
- **synchroniser CA-20** (modifié le 07/12/2026) : Étant donné un fetch, un pull ou un push en échec, alors un `Toast` affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; il reste affiché jusqu'à ce que je le ferme (`specs/suivre-les-resultats.md`, CA-4). Pour un échec faute de réseau (réseau coupé), ce `Toast` est de type hors ligne (`warning`, icône de réseau coupé) ; pour tout autre échec (ex. « Permission denied (publickey). »), il est de type erreur (`danger`, croix dans un cercle). Les branches locales et l'arbre de travail n'ont pas changé.
- **explorer-l-historique CA-5** (modifié le 07/12/2026) : Étant donné le réseau coupé, quand un fetch automatique échoue, alors `FetchStatus` affiche « offline », et ce seul mot, à sa place en ligne 1 de la `Toolbar`, et un `Toast` de type hors ligne (CA-45) affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; aucune branche locale ni l'arbre de travail ne change, et le graphe reste consultable.
- **explorer-l-historique CA-45** (modifié le 07/12/2026) : Étant donné un `Toast` de ce parcours (CA-5, CA-43, CA-44), alors son type est : hors ligne (`warning`, icône de réseau coupé) pour l'échec d'un fetch automatique faute de réseau (CA-5) ; erreur (`danger`, croix dans un cercle) pour CA-43 et CA-44. Couleur et icône de chaque type : `specs/suivre-les-resultats.md`, CA-18, CA-19. Le `Toast` hors ligne est un `Toast` d'erreur (`specs/suivre-les-resultats.md`, CA-4). Chacun porte un bouton de fermeture, est encore affiché 12 s après son apparition et ne disparaît pas seul (`specs/suivre-les-resultats.md`, CA-4) ; aucune ligne de message n'apparaît à la place dans la `Toolbar`, le graphe ou le panneau de droite.
- **explorer-l-historique CA-47** (modifié le 07/12/2026) : Étant donné un fetch automatique en échec (CA-5, CA-43) et son `Toast` d'erreur affiché, quand les fetchs automatiques des 3 minutes suivantes échouent aussi, alors un seul `Toast` d'erreur de fetch automatique est affiché. Quand la cause de l'échec change pendant cette série (ex. réseau coupé, puis « Permission denied (publickey). »), alors le `Toast` affiché est remplacé par un `Toast` du type (CA-45) et du texte du nouvel échec, et un seul `Toast` de fetch automatique reste affiché. Quand je le ferme, alors aucun autre n'apparaît pour les échecs suivants tant qu'aucun fetch n'a réussi, et « offline » reste affiché en ligne 1 ; après un fetch réussi, l'échec suivant affiche de nouveau un `Toast`. Étant donné un fetch automatique réussi, alors aucun `Toast` n'apparaît.

## Décisions de l'humain
### Fiche (08/12/2026)
1. Force push et push de tag dans le périmètre hors ligne : option a, oui (décision de l'humain, 08/12/2026) : `force_push_repository` et `push_tag_repository` rendent, comme `push_repository` et `push_repository_to`, le même `kind` `offline` / `failed`

### Après la revue 1
- Mineur 1 (commentaires d'erreur de `commands.rs`, bindings) : traiter (d'office)
- Mineur 2 (variables d'environnement du faux `ssh` non rétablies) : traiter (d'office)
- Mineur 3 (`fetchToastId` fusionné « ×n » avec Fetch All) : traiter (d'office)
- Pull ff-only hors réseau sur branche divergée rend `offline` : pris en compte (pour information)
- Force push et Push tag sans Toast hors ligne dans l'interface : pris en compte (pour information), conforme au périmètre de la fiche

### Après la revue 2
- Validé sans mineur ; les deux points « pour information » de la revue 1 restent inchangés et sont consignés dans `notes-production.md`

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` (`-p octogit-git`, `-p octogit-app` ou le nom du crate de `src-tauri/Cargo.toml`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web`
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (le contrat de `pull_repository` et `push_repository` change) ; jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css`, aucun token nouveau (`warning`, `danger` déjà utilisés par S-102)
- Conventions : accès à Git par le binaire `git` en sous-processus, sortie brute gardée ; marqueurs hors ligne partagés entre fetch, pull et push, aucune sonde réseau, aucune dépendance ; la vue d'échec de Pull et Push porte un `kind` `offline` / `failed`, comme `FetchFailureView`, et il choisit le type du `Toast` ; type du `Toast` passé par l'appelant ; `snake_case` en Rust, `camelCase` en TypeScript, noms en anglais ; commandes et événements Tauri sans logique dans `app` ; types TypeScript générés depuis Rust (`tauri-specta`)

## Contexte technique
- Spécifications : `specs/synchroniser.md` (validée, révision du 07/12/2026 validée), `specs/explorer-l-historique.md` (validée, CA-5, CA-45, CA-47 amendés le 07/12/2026). `stack.md`, « Accès à Git » (échec faute de réseau, choix de l'humain du 08/12/2026) et « Messages de résultat ».
- Dépendance S-102 (fiche `stories/S-102-toast-en-couleur.md`) : le composant `Toast` et `src/lib/toasts.svelte.ts` reçoivent leur type de l'appelant (succès, neutre, refus ou erreur, hors ligne) ; le type hors ligne existe et se teste, aucun émetteur ne l'utilise. S-103 branche ses émetteurs. Lis la forme réelle de `emit` livrée par S-102 avant de coder. Aujourd'hui `emit` ne rend rien : le remplacement du `Toast` du fetch automatique demande de retrouver ou retirer le `Toast` affiché (`dismiss(id)` existe), à faire sans changer la fusion « ×n » ni les règles de pile.
- Marqueurs : `crates/git/src/fetch.rs` : `OFFLINE_MARKERS` (6 phrases), `FetchError::is_offline` (un délai dépassé `TimedOut` est une coupure, un refus d'authentification n'en est pas une, `Spawn` non). À sortir dans un module commun du crate `git` (`crates/git/src/failure.rs` existe déjà et porte `failure_text` : à lire pour décider s'il l'accueille ou s'il faut un nouveau module, déclaré dans `crates/git/src/lib.rs`), appliqué aussi à `PullError::Failed`, `PullError::TimedOut` (`crates/git/src/pull.rs`) et `PushError::Failed`, `PushError::TimedOut` (`crates/git/src/push.rs`). Le test existant `explorer_l_historique_ca_5_a_failure_is_offline_for_unreachable_hosts_and_timeouts_not_for_a_refused_key` suit les marqueurs.
- `src-tauri/src/fetch.rs` : `FetchFailureView` (`#[serde(tag = "kind", rename_all = "camelCase")]`, `Offline` / `Failed`, `message()`, `From<String>`) sert de modèle ; `pull_repository` (ligne ~62, rend `Result<PullView, String>`, `Timed out` → « Pull timed out. », `Failed` → `failure_text("Pull failed.", …)`), `push_repository`, `push_repository_to`, `push_message` (~432 : « Push timed out. », `failure_text`). Les refus d'Octogit de Pull (modifications non commitées, divergence, opération en cours, `ensure_clean`) restent `failed` avec leur message. Chaque `kind` `offline` garde le même message et la même sortie brute pour « Details ».
- `src-tauri/src/commands.rs` : `pull_repository` (~1067), `push_repository` (~1270), `push_repository_to` (~1296) ; `fetch_repository` / `fetch_all_repository` (~1044-1060) rendent déjà `FetchFailureView`. Enregistrement dans `src-tauri/src/lib.rs`. `src/lib/bindings.ts` régénéré par `pnpm gen:bindings`.
- `src/App.svelte` : `emitGitError(text)` (~893, aujourd'hui type erreur seul : lui donner le type selon `kind`) ; fetch automatique (~445-482 : `fetchOffline = result.error.kind === "offline"`, `fetchFailureGate.failed()` puis `emitGitError(result.error.message)`) ; Fetch All (~1175-1181, `kind` déjà lu) ; Pull (~1130-1134) et Push (~987, ~1092) lisent aujourd'hui `result.error` en chaîne. Un appelant d'`emitGitError` hors fetch, pull et push garde le type erreur.
- `src/lib/fetchScheduler.ts` : `createFetchFailureGate` (`failed`, `succeeded`, `reset` ; un seul `Toast` tant qu'aucun fetch n'a réussi). À étendre pour retenir la cause (offline / failed, texte) du `Toast` affiché et signaler son remplacement quand la cause change ; fermé par l'humain : plus d'émission jusqu'au prochain succès, « offline » reste dans `FetchStatus`. `FetchStatus` inchangé (`src/lib/components/FetchStatus.svelte`).
- Pont de test et fixtures : `src/web-bridge.ts` (`?fetch_interval_ms=<ms>`, `?fake_ssh_mode=offline`), faux `ssh` `fixtures/fake-ssh/ssh` (« ssh: Could not resolve hostname … », code 255 ; refus « Permission denied (publickey). »), `e2e/offline.spec.ts` (CA-5, CA-45, CA-47, CA-46, CA-43), `e2e/git-errors.spec.ts`, `e2e/toast.spec.ts`, `src-tauri/tests/network_robustness.rs` (`offline_repo`, `Sandbox`, `pushable`), `src/lib/fetchScheduler.test.ts`, `src/App.busy.test.ts`, `src/lib/components/FetchStatus.test.ts`.
- Interface : `ux/ecrans/communs.md`, ligne `Toast`, « Couleur et icône » (hors ligne : `warning`, réseau coupé, reste jusqu'à fermeture) ; `ux/ecrans/history.md`, `FetchStatus` ; `ux.md`, « Direction visuelle » et « Icônes ».
- Mémoire des fiches : aucun point « reporter vers S-103 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `History` : `Toast` hors ligne après un fetch automatique faute de réseau (« offline » en ligne 1, `FetchStatus` inchangé), après Fetch All, Pull et Push faute de réseau (avec « Details ») ; `Toast` d'erreur pour un refus « Permission denied (publickey). » ; remplacement du `Toast` de fetch automatique quand la cause change (un seul reste) ; `Toast` fermé : aucun autre ; pile mêlant hors ligne et erreurs, « Dismiss all » avec 3 `Toast` d'erreur ou hors ligne ; Neon ou Kraken, sombre ou clair.
- **Tailles d'écran** : 1500×900 (portable, plein écran) ; 1920×1080 (second écran dédié) ; 1280×720 (minimum de fenêtre)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`, ou `OCTOGIT_PORT` de `.env.local` dans un worktree) ; `?fake_ssh_mode=offline` et `?fetch_interval_ms=<ms>` pour simuler la coupure

## Tests à écrire d'abord
- [ ] synchroniser CA-20 (git) → Rust (`pnpm test:rs -p octogit-git`) : le module commun classe `offline` une sortie portant chacun des 6 marqueurs et un délai dépassé, `failed` un refus « Permission denied (publickey). », « couldn't find remote ref » et un échec de lancement ; mêmes résultats pour fetch, pull et push
- [ ] synchroniser CA-20 (app) → Rust (`src-tauri`, `tests/network_robustness.rs`) : Pull et Push sur un `origin` injoignable rendent `kind` `offline` avec le message et la sortie brute, un refus de clé rend `failed` ; branches locales, `HEAD`, arbre de travail et `.git/config` inchangés ; un refus d'Octogit (modifications non commitées, divergence) rend `failed`
- [ ] synchroniser CA-20 → Vitest (`src/App.busy.test.ts` ou test d'`App`) : Fetch All, Pull et Push en échec `offline` émettent un `Toast` hors ligne avec « Details », un échec `failed` un `Toast` d'erreur
- [ ] explorer-l-historique CA-5 → e2e (`e2e/offline.spec.ts`, `?fake_ssh_mode=offline`) : `FetchStatus` « offline » et `Toast` de type hors ligne (icône réseau coupé, barre `warning`) avec « Details », rien ne change
- [ ] explorer-l-historique CA-45 → e2e (`e2e/offline.spec.ts`) : `Toast` hors ligne encore là 12 s après, fermé par son seul bouton, rien dans la `Toolbar`, le graphe ou le panneau de droite ; refus d'authentification en type erreur (`e2e/offline.spec.ts`, CA-43)
- [ ] explorer-l-historique CA-47 → Vitest (`src/lib/fetchScheduler.test.ts`) et e2e : un seul `Toast` sur une série d'échecs ; réseau coupé puis « Permission denied (publickey). » : `Toast` remplacé, du type et du texte du nouvel échec, un seul reste ; l'inverse aussi ; fermé : aucun nouvel ; après un fetch réussi, l'échec suivant réémet ; fetch automatique réussi : aucun `Toast`
- [ ] synchroniser CA-20 → e2e (`e2e/pull.spec.ts`, `e2e/push.spec.ts`, `e2e/sync.spec.ts`) : Pull, Push et Fetch All faute de réseau en `Toast` hors ligne, avec « Details » ; refus de clé en `Toast` d'erreur

## Hors périmètre
- Le composant `Toast`, son rendu, ses tokens et les émetteurs de succès, neutre ou refus : S-102 (livré avant).
- `FetchStatus` « offline » (affichage et rythme), cadence du fetch automatique (CA-46), sonde réseau, nouvelle dépendance.
- Texte des messages, durée, comportement commun des `Toast` (pile, « Dismiss all », « ×n », focus, `aria-live`).
- Tout autre émetteur de `Toast` d'erreur (lecture du dépôt, profils, commit…) : type erreur inchangé.
- Force push et push de tag : selon la réponse au point 1 de « Décisions de l'humain ».

## Documentation à mettre à jour
- `README.md` : sections « Fetch automatique » (lignes ~107-112 : « émet un `Toast` d'erreur » devient `Toast` hors ligne pour une coupure et d'erreur pour un autre échec ; un seul `Toast` remplacé quand la cause change ; marqueurs désormais partagés avec pull et push, `FetchError::is_offline` déplacé) et « Contrat » (`pull_repository`, `push_repository`, `push_repository_to` rendent `{ kind: "offline" | "failed", message }` comme `fetch_repository`) ; retirer la mention « le type hors ligne est prêt, ses émetteurs viennent avec S-103 » ajoutée par S-102 ; sections Pull et Push : un échec réseau en `Toast` hors ligne avec « Details ».
- `.env.example` : aucune variable ajoutée ; à jour, aucun rattrapage constaté.
- Rattrapage README : aucun retard constaté hors des points ci-dessus.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`e2e/offline.spec.ts`, `e2e/pull.spec.ts`, `e2e/push.spec.ts`, `e2e/sync.spec.ts`, `e2e/toast.spec.ts`, `e2e/git-errors.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `e44552a`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé, 24 fichiers, e2e liés 57 verts | — |
| 2 | reviewer (opus) | `stories/S-103-revue-1.md` : 3 mineurs, 2 pour information | validé |
| 3 | dev (passage 2, mineurs 1 à 3) | bloqué : `pnpm tauri build` coince à l'étape dmg (`bundle_dmg.sh`, sandbox), dmg de travail resté monté, processus encore actif ; tests, lint, format, e2e liés (57) et `network_robustness` (13) verts. Écart : mineur 3, si le Toast du fetch auto fusionne avec un Toast au texte identique, `fetchToastId` reste `null`, et le Toast fusionné n'est pas remplacé quand la cause change | arrêt |
| 4 | humain | processus `bundle_dmg.sh` arrêté, dmg démonté, `pnpm tauri build` relancé hors sandbox : vert. Passage 2 de `dev` tenu pour terminé ; l'écart du mineur 3 (`fetchToastId` reste `null` en cas de fusion) est un détail interne sans contrat touché | reprise |
| 5 | reviewer (défaut) | `stories/S-103-revue-2.md` : 3 mineurs levés, aucun problème, 2 pour information repris | validé |
| 6 | run de fin | `pnpm e2e` (793 tests) vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé depuis `e44552a`) | vert |
