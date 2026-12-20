# Story S-114 : crate `update` et `UpdateBanner`

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-114-bandeau-de-mise-a-jour.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-114 (tranche valeur 30)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-4 (bandeau), CA-5, CA-6, CA-7, CA-10, CA-11, CA-13, CA-15 (partie application)
- Jobs servis : J-20
- Revue renforcée : oui (architecture : nouveau crate `update`, nouvelles dépendances `reqwest` et `semver`)

## Objectif
Octogit lit l'API publique des releases de `jeanalexandre/octogit` au lancement puis toutes les 24 h, ignore brouillons et pré-versions, compare avec `semver` à la version installée, et affiche `UpdateBanner` (« Octogit 1.3.0 is available. », `Open release page`, ×) sous la `Toolbar` sur tous les écrans, sans rien télécharger ni installer. Le changelog (CA-4, partie texte) et CA-12 sont à S-115.

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-4 (partie bandeau)** : Étant donné la version 1.2.0 installée et une release stable 1.3.0 publiée, quand je lance Octogit, alors il affiche que la version 1.3.0 est disponible. (Le changelog, de texte identique à la page de la release, est à S-115.)
- **distribuer-et-mettre-a-jour CA-5** : Étant donné la notification de CA-4 affichée, alors aucun fichier n'est téléchargé ni installé par Octogit, et la version en cours reste 1.2.0 jusqu'à ce que j'installe moi-même la version 1.3.0.
- **distribuer-et-mettre-a-jour CA-6** : Étant donné la version installée égale à la dernière release stable publiée, ou seule une release plus récente marquée brouillon ou pré-version, quand Octogit vérifie les versions publiées, alors aucune notification ne s'affiche.
- **distribuer-et-mettre-a-jour CA-7** : Étant donné Octogit installé, alors aucun écran ne propose d'installer une mise à jour, de revenir à une version précédente, de régler la fréquence de vérification ni de désactiver les notifications.
- **distribuer-et-mettre-a-jour CA-10** : Étant donné Octogit lancé avec la version 1.2.0 et resté ouvert, sans release plus récente au lancement et sans notification fermée pendant cette session, quand une release stable 1.3.0 est publiée puis que 24 h se sont écoulées depuis la dernière vérification, alors la notification de CA-4 s'affiche sans relancer Octogit.
- **distribuer-et-mettre-a-jour CA-11** : Étant donné la notification de CA-4 affichée, quand j'active `Open release page`, alors la page de la release 1.3.0 s'ouvre dans le navigateur par défaut ; quand je la ferme, elle disparaît et ne s'affiche plus pendant cette session, y compris après une ou plusieurs vérifications de 24 h avec Octogit resté ouvert, puis s'affiche de nouveau au lancement suivant tant que la version installée reste 1.2.0.
- **distribuer-et-mettre-a-jour CA-13** : Étant donné la version 1.2.0 installée, une release stable 1.3.0 publiée et la machine hors ligne, quand je lance Octogit, alors aucune notification et aucun message ne s'affichent ; quand la connexion revient, la notification de CA-4 s'affiche à la vérification suivante, 24 h après la précédente.
- **distribuer-et-mettre-a-jour CA-15 (partie application)** : Étant donné la version 1.2.0 installée et la release 1.3.0 retirée des releases GitHub ou repassée en pré-version, alors Octogit n'en affiche aucune notification ni aucun changelog ; étant donné la version 1.3.0 installée puis retirée et la release stable 1.2.1 publiée, aucune notification ne propose la version 1.2.1.

Détail de `ux/ecrans/communs.md` (`UpdateBanner`, 18/12/2026) à respecter : barre fine sous la `Toolbar`, au même endroit que `OperationBanner`, sur tous les écrans ; état durable, jamais un `Toast` ; échec de vérification : rien, aucun message ; avec `OperationBanner`, les deux s'empilent, `OperationBanner` au-dessus. Le bouton « What's new » n'existe pas encore (S-115) : ne pas l'ajouter.

## Décisions de l'humain
### Fiche (20/12/2026)
1. Fermé, le bandeau revient-il pour une version encore plus récente publiée pendant la session : option a (20/12/2026). Non, il reste fermé jusqu'au lancement suivant, quelle que soit la version (lecture littérale de CA-11).
2. Cadence des 24 h : minuterie de l'interface ou de Rust : option b (20/12/2026). Minuterie dans Rust, qui émet un événement vers l'interface, conformément à `stack.md` ; les e2e étendent le flux SSE du pont de test.

### Arrêt de dev (20/12/2026)
3. `pnpm tauri build` bloqué à l'étape `bundle_dmg.sh` dans le sandbox : option b (20/12/2026). Pour cette vérification seule, `pnpm tauri build --bundles app` est autorisé. La compilation release et `Octogit.app` sont vérifiées ; le `.dmg` ne l'est pas, le build complet reste à la charge de l'humain à la main (à noter dans « Pour toi »). L'humain démonte l'image et tue `bundle_dmg.sh` avant la reprise.

### Après la revue 1
4. Mineur 4 (décalage `UpdateBanner` suivant `merging` sans `operation`) : traiter (d'office), passage 2.
5. « À décider » `ux.md` place `UpdateBanner` « sous la Toolbar » alors qu'`OperationBanner` est au-dessus : le code suit `OperationBanner`. Ne change pas le code de la story : en attente de l'humain, option a (20/12/2026) : corriger `ux.md` par `/ksm:ux` (« au-dessus de la Toolbar »), à la charge de l'humain après le lot.
6. « À décider » retrait d'une release pendant la session : le bandeau reste jusqu'au lancement suivant (la minuterie n'émet que « trouvé », jamais « plus rien »). Option proposée : conserver pour S-114 (fiche : « rien à faire de plus ») et trancher le comportement pour S-115 via `/ksm:plan`. Option a (20/12/2026) : comportement conservé pour S-114 ; le cas d'une release retirée en cours de session est à trancher pour S-115 par `/ksm:plan`.
7. Pour information : `check_update` et la minuterie de l'application ne sont pas exercés par un test automatique (seul le pont l'est) : à vérifier à la main dans `pnpm tauri dev` ; `aws-lc` (C) compilé par `rustls` : le premier build Windows/Ubuntu de la release le dira. Pris en compte (pour information).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test) ; `pnpm tauri dev` seulement pour l'ouverture réelle du navigateur (port 1420, non isolé)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (commande et types ajoutés au contrat) ; jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs ; aucune couleur nouvelle
- Conventions : crate `crates/update` (nom de crate `octogit-update`, sans Tauri), à ajouter aux `members` de `Cargo.toml` ; `app` (`src-tauri`) ne contient que commandes et événements, sans logique ; composant Svelte `UpdateBanner.svelte` dans `src/lib/components/`, nom exact de `ux.md` ; CSS natif propre au composant ; interface en anglais ; icônes Lucide (16 px, trait 1,8 px) ; focus visible, tout au clavier, texte >= 12 px ; types Rust vers TypeScript par `tauri-specta` ; ouverture d'une adresse par le plugin `opener` appelé depuis `platform` ; `snake_case` en Rust, `camelCase` en TypeScript ; dépendances Rust acceptées : `reqwest` et `semver` (crate `update`), aucune autre ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; jamais d'appel réel à GitHub dans les tests ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
Sources : `stack.md` (« Architecture » découpage, « Intégrations » services externes, « Commandes de qualité »), `ux/ecrans/communs.md` (`UpdateBanner`, `OperationBanner`), `ux.md` (principes 6 et 7 ; « Direction visuelle » : rayons 7 px, densité, tokens `surface-raised`, `border`, `ink`, `link`, `focus`).
- **Crate `update`** (nouveau, `crates/update/Cargo.toml`, `octogit-update`, héritage de `[workspace.package]` comme `crates/store/Cargo.toml`) : appelle en HTTPS la liste des releases de `jeanalexandre/octogit` (lecture seule, sans compte ni jeton, GET, en-tête `User-Agent` requis par GitHub) ; écarte brouillons (`draft`) et pré-versions (`prerelease`) ; lit le tag `vX.Y.Z` (retirer le `v`, tag non conforme à semver ignoré) ; compare par `semver` à la version installée ; rend la release stable la plus récente strictement supérieure (version, adresse de sa page `html_url`), ou rien. Une release retirée n'est plus dans la liste : rien à faire de plus (CA-15). Toute erreur (réseau, statut, JSON invalide) rend « rien » sans bruit. Garder une fonction pure (liste JSON, version installée) testable sans réseau. L'adresse de l'API se lit dans une variable d'environnement (`OCTOGIT_RELEASES_URL`, défaut : l'API publique de `jeanalexandre/octogit`), fixée par les tests.
- **Tests Rust du crate** : serveur HTTP local d'exemple dans le test (écouteur `std::net::TcpListener` dans un fil, sans dépendance de plus) qui rend des listes : stable plus récente, version égale, brouillon et pré-version plus récents, release retirée, plusieurs stables (la plus récente gagne), JSON invalide, statut 500, serveur arrêté (hors ligne).
- **`app`** : une commande de vérification dans `src-tauri/src/` (nouveau module, par exemple `update.rs`, modèle `src-tauri/src/about.rs` et `fetch.rs`), ajoutée à `collect_commands!` dans `builder()` de `src-tauri/src/lib.rs` (vers la ligne 65) ; elle lit la version installée (`app.package_info().version`) et appelle le crate ; vue sérialisable `UpdateView` (version, adresse de la page) ; erreur du crate jamais remontée à l'interface (la commande rend « aucune mise à jour »). Une commande d'ouverture de la page de release : `open_release_page(url)` appelée par l'interface, qui passe par `crates/platform/src/lib.rs` (modèle : `open_git_install_page`, vers la ligne 419, `app.opener().open_url`) ; n'ouvrir qu'une adresse `https://github.com/jeanalexandre/octogit/releases/…` (refuser toute autre). Pont de test : `src-tauri/examples/octogit-bridge.rs` expose les commandes ; y ajouter les deux ; `vite.config.ts` (liste de en-têtes `x-octogit-…` vers variables d'environnement, vers la ligne 73) reçoit l'en-tête de l'adresse de l'API (`x-octogit-releases-url` vers `OCTOGIT_RELEASES_URL`) ; l'ouverture est simulée comme celle de la page de Git (`OCTOGIT_FAKE_OPEN_LOG`, `?fake_open_log=` déjà géré).
- **Mode web** : `src/web-bridge.ts` : paramètre d'adresse `?releases_url=<adresse>` (en-tête vers le pont, comme `test_path`) ; l'intervalle de 24 h se raccourcit par `?update_interval_ms=<ms>` (comme `fetch_interval_ms`, lu dans `window.__octogitUpdateIntervalMs`) ; documenter les deux en tête du fichier. La version installée vient de `?app_version=` (déjà là, S-112) : côté Rust la commande lit la vraie version, donc le pont doit recevoir la version simulée (en-tête `x-octogit-app-version` vers `OCTOGIT_APP_VERSION`, lue seulement par le pont de test) : ajouter dans la même liste de `vite.config.ts`.
- **Interface** : `src/App.svelte` (gros fichier : repérer par `git grep -n "OperationBanner" src/App.svelte` : import vers la ligne 66, `bannerHeight` vers 128 et 659, rendu vers 2524) ; monter `UpdateBanner` à la racine, au même endroit que `OperationBanner`, sans bouger la mise en page : l'empilement avec `OperationBanner` (au-dessus) et la variable CSS `--banner-h` (App.svelte vers la ligne 659, lue par les écrans pour leur hauteur) doivent compter la hauteur du bandeau en plus ; lire `src/lib/components/OperationBanner.svelte` pour le patron (liaison de `height`). Vérification au lancement puis par minuterie (24 h par défaut ; modèle : `src/lib/fetchScheduler.ts`, `intervalMs` injectable, `window.__octogitFetchIntervalMs` lu vers la ligne 485 de `App.svelte`) ; état « fermée » tenu en mémoire pour la session, jamais écrit sur disque (une fermeture revient au lancement suivant, CA-11) ; la fermeture masque aussi pour les vérifications suivantes.
- **Dialogue d'à côté** : `ChangelogDialog` et « What's new » sont à S-115 : ne rien prévoir.
- **Tests d'interface** : patron des tests voisins `src/lib/components/OperationBanner.test.ts` et `src/App.test.ts` (version et événements simulés).
- **Dépendance** : `reqwest` avec TLS rustls et sans fonctionnalités inutiles (`default-features = false`, `json` seulement si utile) pour garder l'arbre de dépendances court ; choisir les fonctionnalités minimales, `Cargo.lock` suit. `pnpm audit:deps` doit rester vert.

## Interface à vérifier
- **Écrans et états** : `UpdateBanner` (`ux/ecrans/communs.md`) : disponible (sur `History` et sur `Welcome`) · fermée (absente) · avec `OperationBanner` (empilés, `OperationBanner` au-dessus) · aucune release plus récente, pré-version seule, hors ligne : rien affiché
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`), avec `?app_version=1.2.0&releases_url=<serveur d'exemple>&update_interval_ms=<ms>` ; l'ouverture réelle du navigateur ne se voit que dans `pnpm tauri dev`

## Tests à écrire d'abord
- [ ] CA-4 (bandeau), CA-6, CA-15 → Rust, `pnpm test:rs -p octogit-update` : serveur HTTP local d'exemple ; la plus récente stable strictement supérieure est rendue avec l'adresse de sa page ; version égale, plus ancienne, brouillon ou pré-version seuls, release retirée de la liste, tag illisible : rien ; installée 1.3.0 et stable 1.2.1 : rien
- [ ] CA-13 → Rust, `pnpm test:rs -p octogit-update` : JSON invalide, statut 500, serveur injoignable : rien, sans panique ni erreur remontée
- [ ] CA-4, CA-5 → Vitest `src/lib/components/UpdateBanner.test.ts` : texte « Octogit 1.3.0 is available. », `Open release page` et fermeture ×, aucun bouton d'installation ni de réglage (CA-7)
- [ ] CA-10, CA-11, CA-13 → Vitest au niveau de `App` (minuterie injectée) : bandeau au lancement ; apparition à la vérification suivante sans relance ; hors ligne puis connexion revenue : bandeau à la vérification suivante, sans message entre-temps ; fermé, il ne revient pas après une ou plusieurs vérifications ; `Open release page` appelle la commande d'ouverture avec l'adresse de la release
- [ ] CA-4, CA-5, CA-6, CA-7, CA-10, CA-11, CA-13, CA-15 → Playwright `e2e/update-banner.spec.ts` (patron des e2e voisins, `e2e/helpers.ts`) : serveur HTTP local par test (releases d'exemple) ; 1.3.0 stable : bandeau sur `History` et sur `Welcome` ; égale, pré-version seule, brouillon seul : rien ; hors ligne : rien ; fermer puis vérification suivante : rien ; ouverture de la page dans le journal du faux ouvreur ; aucun écran n'offre d'installer, de revenir en arrière, de régler la fréquence ni de désactiver ; avec une opération en cours, les deux bandeaux s'empilent
- [ ] CA-5 → vérification dans les tests Rust et e2e : aucune requête autre que la liste des releases (le serveur d'exemple compte ses requêtes), aucun fichier écrit dans le dossier de données

## Hors périmètre
- `ChangelogDialog`, « What's new », texte du changelog, CA-12 (S-115) ; changelog dans la commande ou la vue : seulement version et adresse de la page.
- Workflow de release, conservation des releases, retrait d'une version défectueuse (S-111, S-113) ; `AboutDialog` (S-112) ; `DataVersionError` (S-116).
- Téléchargement, installation, plugin `updater`, réglage de la fréquence, « ne plus me prévenir », message en cas d'échec de vérification, mémorisation de la fermeture sur disque.
- Toute autre API GitHub, jeton, compte ; toute autre dépendance que `reqwest` et `semver` ; `stack.md`, `ux.md`, `ux/` (déjà à jour).
- Montée de `serde_json`, `vite` ou autre dépendance existante (S-117 est faite).

## Documentation à mettre à jour
- `CHANGELOG.md` : une entrée en français sous « Unreleased » (story visible) : Octogit signale une nouvelle version stable dans un bandeau (« Open release page », fermeture), sans rien télécharger ni installer.
- `README.md` : ajouter une section courte (près de « Fetch automatique ») sur la vérification des versions : lecture seule de l'API publique des releases de `jeanalexandre/octogit` au lancement puis toutes les 24 h, brouillons et pré-versions ignorés, échec silencieux, bandeau fermé revenant au lancement suivant ; compléter « Organisation du repo » : `crates/update`.
- `.env.example` : `OCTOGIT_RELEASES_URL` (adresse de l'API des releases, défaut documenté, réservé aux tests) et paramètres d'adresse de test `?releases_url=` et `?update_interval_ms=` ; `OCTOGIT_APP_VERSION` s'il est ajouté (pont de test seulement).
- `src/web-bridge.ts` (en-tête) : paramètres `releases_url`, `update_interval_ms` documentés.
- Rattrapage : la section « Organisation du repo » du README ne cite pas encore `crates/update` (créé ici) ; aucun autre retard constaté dans `.env.example`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/update-banner.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence (il changera : `reqwest`, `semver`)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `1d3c496`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| fin | run de fin | `pnpm e2e` : 851 passés, 1 échec `e2e/panel.spec.ts:144` (CA-10, 1280x720, écart de position de 23 px) ; relancé seul puis le fichier entier : vert. Test non modifié par la story, sans bandeau le diff de `App.svelte` ne change pas la mise en page : instable préexistant, pour information. `pnpm audit:deps` (Cargo.lock changé) : aucune vulnérabilité, avertissements déjà connus. | — |
| 3 | reviewer | validé, aucun problème. Détail : `stories/S-114-revue-3.md`. | validé |
| 3 | dev | terminé : test de la garde du pont refait (proxy témoin, rouge constaté en retirant la garde), 12 e2e verts. | — |
| 2 | dev | terminé : problèmes 1 à 4 corrigés ; build par `pnpm tauri build --bundles app` ; e2e liés 11 verts. Rouge non constaté sur les 3 tests ajoutés. | — |
| 2 | reviewer | à corriger : 1 bloquant (le test e2e « sans releases_url » passe `releases_url: ""` et ne peut pas échouer si la garde du pont est retirée) ; problèmes 2, 3, 4 levés. Détail : `stories/S-114-revue-2.md`. | à corriger |
| 1 | reviewer | à corriger : 3 bloquants (pont de test appelle la vraie API GitHub sans `releases_url` ; `open_release_page` contournable par `%2e%2e` et `\`; `Welcome` déborde de la hauteur du bandeau), 1 mineur (décalage `OperationBanner`). Détail : `stories/S-114-revue-1.md`. Écarts de dev jugés avant la revue, aucun ne touche un contrat : `watch_updates` est un argument du pont de test (pas une commande Tauri), le flux SSE est celui décidé en fiche (décision 2) ; `OCTOGIT_UPDATE_INTERVAL_MS` est une variable de test, comme `OCTOGIT_RELEASES_URL` ; tags `vX.Y.Z-pre` écartés conforme à « tag non conforme `vX.Y.Z` ignoré » ; échec d'`open_release_page` en `Toast` d'erreur conforme au patron d'erreur de l'application. | à corriger |
| 1 | dev | bloqué (environnement) : code, tests (Rust, Vitest, 9 e2e liés), lint et format verts ; `pnpm tauri build` compile et produit `Octogit.app` mais `bundle_dmg.sh` ne se termine pas dans le sandbox (image `rw.*.dmg` restée montée). Écarts à examiner : commande `watch_updates` et flux SSE du pont de test, variable `OCTOGIT_UPDATE_INTERVAL_MS`, tags `vX.Y.Z-pre` écartés, refus de `open_release_page` en Toast d'erreur. Rien commité. | — |
