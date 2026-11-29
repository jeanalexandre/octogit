# Story S-81 : Fetch automatique et lecture du dépôt en `Toast`

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-81-fetch-automatique-toast.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-81 (tranche valeur 18) : « Fetch automatique et lecture du dépôt en `Toast` : « offline » seul en ligne 1, fetch suspendu puis repris (minute qui réussit ou Fetch manuel), un seul `Toast` d'erreur tant qu'aucun fetch n'a réussi, aucun `Toast` pour un fetch automatique réussi ; échec de lecture : graphe précédent gardé avec `Toast` d'erreur. Évolution de S-6 et S-55 »
- Critères couverts : `specs/explorer-l-historique.md` CA-5, CA-43, CA-44, CA-45, CA-46, CA-47
- Jobs servis : J-1
- Revue renforcée : non

## Objectif
Le fetch automatique en échec et la lecture du dépôt en échec s'annoncent par un `Toast` d'erreur (S-77) au lieu d'un texte en ligne ; `FetchStatus` n'affiche plus que « offline » hors ligne, et un seul `Toast` d'erreur de fetch automatique paraît tant qu'aucun fetch n'a réussi.

## Critères d'acceptation
- **explorer-l-historique CA-5** (modifié le 28/11/2026) : Étant donné le réseau coupé, quand un fetch automatique échoue, alors `FetchStatus` affiche « offline », et ce seul mot, à sa place en ligne 1 de la `Toolbar`, et un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; aucune branche locale ni l'arbre de travail ne change, et le graphe reste consultable.
- **explorer-l-historique CA-43** (ajouté le 28/11/2026) : Étant donné un fetch automatique qui échoue pour une autre raison que le réseau (ex. « Permission denied (publickey). »), alors un `Toast` d'erreur affiche un message d'une ligne (ex. « Fetch failed: Permission denied (publickey). ») et un lien « Details » qui montre la sortie brute de Git ; aucune branche locale ni l'arbre de travail ne change.
- **explorer-l-historique CA-44** (ajouté le 28/11/2026) : Étant donné une lecture du dépôt par Git en échec (graphe, refs, détail ou diff d'un commit), alors le graphe de la dernière lecture réussie reste affiché, et un `Toast` d'erreur affiche un message d'une ligne et un lien « Details » qui montre la sortie brute de Git ; aucune branche, ni l'index, ni l'arbre de travail ne change.
- **explorer-l-historique CA-45** (ajouté le 28/11/2026) : Étant donné un `Toast` d'erreur de ce parcours (CA-5, CA-43, CA-44), alors il porte un bouton de fermeture, il est encore affiché 12 s après son apparition et ne disparaît que par ce bouton ; aucune ligne de message n'apparaît à la place dans la `Toolbar`, le graphe ou le panneau de droite.
- **explorer-l-historique CA-46** (ajouté le 28/11/2026) : Étant donné `FetchStatus` à « offline » après l'échec d'un fetch automatique, quand le réseau revient, alors au plus tard 1 min plus tard un fetch automatique réussit et `FetchStatus` affiche de nouveau l'âge relatif du dernier fetch réussi, sans geste de ma part ; quand je lance un Fetch manuel qui réussit avant ce délai, alors `FetchStatus` quitte « offline » dès sa fin et les fetchs automatiques reprennent toutes les minutes (Fetch manuel et son `Toast` : `specs/synchroniser.md`, CA-3).
- **explorer-l-historique CA-47** (ajouté le 28/11/2026) : Étant donné un fetch automatique en échec (CA-5, CA-43) et son `Toast` d'erreur affiché, quand les fetchs automatiques des 3 minutes suivantes échouent aussi, alors un seul `Toast` d'erreur de fetch automatique est affiché ; quand je le ferme, alors aucun autre n'apparaît pour les échecs suivants tant qu'aucun fetch n'a réussi, et « offline » reste affiché en ligne 1 ; après un fetch réussi, l'échec suivant affiche de nouveau un `Toast`. Étant donné un fetch automatique réussi, alors aucun `Toast` n'apparaît.

## Décisions de l'humain
### Fiche (2026-11-28)
1. `FetchStatus` après un échec de fetch automatique qui n'est pas une coupure réseau (CA-43) : 1a, `FetchStatus` garde « fetched n min ago », seul le `Toast` signale l'échec ; « offline » réservé à la coupure réseau
### Passage 1
1. CA-5 et CA-43, raison et « Details » du fetch automatique : a, passage à `detailed = true` dans `fetch_repository` (`src-tauri/src/fetch.rs`) autorisé, tests Rust qui attendent « Fetch failed. » mis à jour ; `src-tauri/src/fetch.rs` et ses tests s'ajoutent au périmètre de la fiche (ni signature, ni événement, ni `bindings.ts`)
2. CA-44, `OpenError` (`notARepository`, `repositoryNotFound`) sans sortie brute : a, écart accepté, message d'une ligne sans « Details » pour ces deux cas

### Après la revue 1
1. Mineur README.md:23 (puces collées) : traiter (d'office)
2. Mineur test `createFetchFailureGate` isolé : couvert par le bloquant 1, rien de plus (d'office)
3. Test CA-47 qui vide `toastState.items` à la main : pris en compte (pour information) ; `dev` peut passer par le bouton de fermeture si simple
### Après la revue 2
1. Mineur README.md:101 (puce `FetchStatus` trop longue) : traiter, scinder en puces (d'office)
2. Captures d'interface non prises (pont Rust et fixtures requis) : pris en compte (pour information) ; rendu vérifié par code et e2e seulement
### Après la revue 3
1. Captures d'interface jamais prises : pris en compte (pour information)

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici, aucun code Rust)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact, aucun contrat Tauri ne change)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), aucune couleur nouvelle
- Conventions : composants Svelte au nom exact de `ux.md` ; état partagé et `Toast` de S-77 (écrit à la main, sans bibliothèque) ; CSS natif ; noms en anglais, `camelCase` en TypeScript ; interface en anglais ; texte ≥ 12 px, jamais d'information par la couleur seule

## Contexte technique
- Spec : `specs/explorer-l-historique.md` (validée le 28/11/2026). Pas de maquette propre : `ux/maquettes/history.html` section 3 (« Offline / error → Toast (error stays until closed) ») et section 9 (`Toast`) ; `ux/ecrans/history.md` (ligne `FetchStatus`, « États ») et `ux/ecrans/communs.md` (`Toast`).
- Dépend de S-77 : module de file `src/lib/toasts.svelte.ts` (ou nom équivalent) avec `emit({ variant: "simple" | "error", text, details? })` et couche `Toast` montée dans `src/App.svelte`. Lire la fiche `stories/S-77-composant-toast-commun.md` et le code livré pour le nom exact. Dépend de S-78 : `FetchStatus` est en ligne 1 de la `Toolbar` (`src/lib/screens/History.svelte`) ; ne pas refaire cette mise en page.
- Fetch automatique : `src/App.svelte`, `$effect` « Fetch en fond à l'ouverture puis chaque minute » (vers les lignes 434 à 469) : `scheduleFetch({ path, intervalMs, run })`, `run` appelle `commands.fetchRepository(path)`. Aujourd'hui un échec ne fait que poser `fetchOffline = result.error.kind === "offline"` ; l'erreur est `{ kind: "offline" | "failed", message }` (message d'une ligne et sortie brute : `splitGitError` de `src/lib/gitError.ts`, comme S-77). Ajouter : un `Toast` d'erreur à l'échec (CA-5, CA-43 ; texte « Fetch failed: <raison> » pour une autre raison que le réseau), émis une seule fois tant qu'aucun fetch n'a réussi (drapeau d'état dans `App.svelte`, remis à zéro à tout fetch réussi, automatique ou Fetch All manuel ; réarmé par changement de dépôt) ; fermer le `Toast` n'en fait pas revenir un (CA-47). Un fetch automatique réussi n'émet rien.
- Suspension et reprise (CA-46) : `src/lib/fetchScheduler.ts` (`scheduleFetch` saute déjà les tours pendant un fetch en cours ; `runFetchNow` pour le Fetch All manuel). La planification continue toutes les minutes après un échec et reprend « offline » levé au premier succès ; ne la couper que si le code actuel ne tient pas CA-46 (`tick` attrape déjà l'échec de `run`). Fetch All manuel : `fetchAll(path)` (vers les lignes 1089 à 1117) lève `fetchOffline` à son succès ; son `Toast` est de S-77 (succès, échec) et S-80 : ici, seulement qu'un Fetch All réussi réarme l'émission du `Toast` du fetch automatique. Le commentaire de `scheduleFetch` (« L'état « erreur » : S-53 ») est à mettre à jour.
- `FetchStatus` : `src/lib/components/FetchStatus.svelte` affiche aujourd'hui « ○ offline — retrying every minute · last fetched … » ; le réduire à « offline » seul (CA-5), sans « retrying every minute » ni « last fetched », avec `role="status"` et lisible sans la couleur. Tests : `FetchStatus.test.ts`.
- Lecture du dépôt en échec (CA-44, CA-45) : `refreshRepository(path)` (`src/App.svelte`, vers la ligne 607 : `commands.openRepository`, qui rend aujourd'hui rien en cas d'échec) ; `loadDetail(id)` (vers la ligne 2035, `commands.getCommitDetail`) et `loadFileDiff(file)` (vers la ligne 357, `commands.commitFileDiff`) qui lèvent le message ; `History.svelte` montre aujourd'hui `detailError` en `<p class="error" role="alert">` dans le panneau de droite (vers les lignes 306, 375-380, 1034-1035) : le remplacer par le `Toast` d'erreur (message d'une ligne et « Details »), le graphe et la sélection précédents restant affichés, aucune ligne dans le panneau. L'ouverture initiale d'un dépôt qui échoue (`refuse`, `Welcome`) est hors périmètre.
- E2E à adapter : `e2e/offline.spec.ts` (attend « ○ offline » ; faux `ssh` `?fake_ssh_mode=offline&fetch_interval_ms=1000`, mode `denied` pour un échec non réseau), `e2e/fetch.spec.ts`, `e2e/git-errors.spec.ts`. Tests existants de composants : `src/lib/fetchScheduler.test.ts`, `FetchStatus.test.ts`, `src/lib/screens/History.test.ts`, `src/App.busy.test.ts`.
- Reports des fiches antérieures : S-6 (fetch automatique, `FetchStatus`) et S-55 (« offline », `fetchOffline`) sont les stories que celle-ci fait évoluer ; aucun point « reporter vers S-81 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `History` : `FetchStatus` « offline » seul en ligne 1 de la `Toolbar` ; `Toast` d'erreur d'un fetch automatique (réseau coupé, puis refus d'authentification « Fetch failed: Permission denied (publickey). ») avec « Details » ouvert ; un seul `Toast` après plusieurs échecs, aucun nouveau après fermeture ; retour du réseau (`FetchStatus` reprend « fetched n min ago », aucun `Toast`) ; lecture en échec (détail d'un commit, diff) : graphe gardé et `Toast` d'erreur, panneau de droite sans ligne d'erreur ; `Toast` encore affiché à 12 s ; les quatre combinaisons Neon / Kraken × sombre / clair pour `FetchStatus` « offline ».
- **Tailles d'écran** : 1500×900 (portable, plein écran) ; 1920×1080 (second écran dédié) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree ; `?fake_ssh_mode=offline&fetch_interval_ms=1000`)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-5 → e2e `offline.spec.ts` : `FetchStatus` dit « offline » et ce seul mot, `Toast` d'erreur d'une ligne avec « Details » (sortie brute), graphe consultable, branches locales et arbre inchangés ; Vitest `FetchStatus.test.ts` : « offline » seul, sans « retrying » ni « last fetched »
- [ ] explorer-l-historique CA-43 → e2e (`fake_ssh_mode=denied`) : `Toast` « Fetch failed: Permission denied (publickey). » avec « Details » ; aucune branche locale ni arbre ne change
- [ ] explorer-l-historique CA-44 → Vitest (`History.test.ts` / `App`) : `getCommitDetail`, `commitFileDiff` ou `openRepository` en échec garde le graphe et émet un `Toast` d'erreur avec « Details » ; e2e si l'échec est simulable par le pont
- [ ] explorer-l-historique CA-45 → e2e : `Toast` encore affiché à 12 s, fermé seulement par son bouton ; aucune ligne d'erreur dans la `Toolbar`, le graphe ni le panneau de droite
- [ ] explorer-l-historique CA-46 → Vitest (`fetchScheduler.test.ts`, minuterie simulée) et e2e `offline.spec.ts` : le réseau revient, `FetchStatus` reprend l'âge relatif en moins d'une minute sans geste ; Fetch manuel réussi avant ce délai : « offline » levé dès sa fin, fetchs automatiques repris
- [ ] explorer-l-historique CA-47 → Vitest (`fetchScheduler.test.ts` ou `App`) : trois minutes d'échecs, un seul `Toast` ; fermé, aucun autre ; « offline » reste ; après un fetch réussi, l'échec suivant émet de nouveau ; un fetch automatique réussi n'émet rien

## Hors périmètre
- Le composant `Toast`, sa file et la couche : S-77. `Toast` du Fetch All manuel, de Pull et Push, indicateur d'attente, aspect de Push bloqué : S-77 et S-80.
- Mise en page de la `Toolbar`, place de `FetchStatus` et de l'avance / retard : S-78 ; `ThemeSwitch` et `SearchBox` : S-79.
- Ouverture d'un dépôt qui échoue (`refuse`, `Welcome`, dépôt introuvable : `specs/demarrer-un-depot.md`) ; erreurs des écritures (commit, branches, merge, etc. : S-82 à S-88).
- Commandes, événements et contrats Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, specs.

## Documentation à mettre à jour
- `README.md`, section « Fetch automatique » : `FetchStatus` affiche « offline » seul (plus « ○ offline — retrying every minute · last fetched … ») ; un échec de fetch automatique (coupure ou autre) affiche un seul `Toast` d'erreur avec « Details » tant qu'aucun fetch n'a réussi, rien pour un fetch réussi ; supprimer « L'état « erreur » … reste à venir (S-53) » ; échec de lecture : graphe gardé et `Toast` d'erreur.
- Rattrapage : la ligne 103 du README place `SyncButton` « à côté de `FetchStatus` » et parle de « Fetching… » : à aligner sur l'état livré par S-78 et S-80 seulement si ces stories sont déjà livrées ; sinon ne pas y toucher.
- `.env.example` : aucune (variables inchangées ; `?fetch_interval_ms` et `?fake_ssh_mode` y sont déjà décrits, à jour).

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés (`offline`, `fetch`, `git-errors`)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué : `src-tauri/src/fetch.rs:13` appelle `run_and_reread(path, octogit_git::fetch, false)`, l'erreur du fetch automatique devient « Fetch failed. » sans raison ni sortie brute ; CA-5 et CA-43 exigent la raison et « Details ». Passer `detailed` à `true` est un changement Rust hors fiche (texte d'erreur de `fetch_repository`, tests Rust à ajuster). Code et tests de la story déjà écrits (9 fichiers), docs non mises à jour, 3 e2e `offline.spec.ts` et 3 e2e `git-errors.spec.ts` (171, 195, 223) en suspens. Écarts : `OpenError` sans sortie brute donc Toast sans « Details » pour `refreshRepository` ; `loadFileDiff` en échec ferme la vue ; `App.busy.test.ts` fixe `getCommitDetail` en attente. | — |
| 1 | dev (reprise) | terminé : 13 fichiers, `fetch.rs` rend « Fetch failed: <raison> » + sortie brute, README à jour, e2e offline (5) et git-errors adaptés, qualité verte | — |
| 3 | dev | terminé : assertion `count` (rouge constaté « expected 4 be 1 »), README scindé, lint vert | — |
| 3 | reviewer | aucun problème, mutation rouge confirmée | validé (`stories/S-81-revue-3.md`) |
| 2 | dev | terminé : tests `App` du réarmement (automatique, Fetch All), diff en échec, README ; preuves par mutation ; qualité verte (Rust instable connu, vert isolé) | — |
| 2 | reviewer | 1 bloquant (test « un seul Toast » sans rouge : `count` à vérifier), 1 mineur README | à corriger (`stories/S-81-revue-2.md`) |
| 1 | reviewer | 2 bloquants (pas de test `App` du réarmement CA-47 ; diff en échec CA-44 non testé), 2 mineurs | à corriger (`stories/S-81-revue-1.md`) |
