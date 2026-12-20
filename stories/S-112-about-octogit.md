# Story S-112 : « About Octogit » et AboutDialog

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-112-about-octogit.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-112 (tranche valeur 29)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-14
- Jobs servis : J-19, J-20
- Revue renforcée : non

## Objectif
« About Octogit » figure dans le menu de l'application (macOS : menu Octogit ; Windows et Linux : menu d'aide) et ouvre `AboutDialog` : icône d'application, nom, version installée lue par `getVersion`, Close (Échap).

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-14** : Étant donné Octogit installé depuis la release 1.2.0, quand j'ouvre « About Octogit » depuis le menu de l'application, alors le numéro de version affiché est 1.2.0.

Le menu natif n'est pas couvert par les e2e (`stack.md`, « Tests de bout en bout » : menu natif en test manuel) : le nom de l'entrée et son emplacement se vérifient à la main dans `pnpm tauri dev`, sur macOS ; le dialogue, la version affichée et la fermeture sont couverts par des tests.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test) ; `pnpm tauri dev` pour le menu natif (port 1420, un seul à la fois, non isolé)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (l'événement ajouté entre dans le contrat) ; jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs ; aucune couleur nouvelle
- Conventions : composant Svelte `AboutDialog.svelte` dans `src/lib/components/`, nom exact de `ux.md` ; CSS natif propre au composant ; interface en anglais ; icônes Lucide seulement (l'icône d'application n'en est pas une) ; focus visible, tout au clavier ; types Rust vers TypeScript par `tauri-specta` ; la logique reste hors de `app` (crate `platform` pour ce qui est propre à un système) ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; aucune dépendance nouvelle ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
Sources : `stack.md` (« Architecture », « Livraison », « Numéro de version »), `ux/ecrans/dialogues.md` (ligne `AboutDialog`, 18/12/2026, sans maquette), `ux.md` (J-20 ; « Direction visuelle »).
- **Version** : `getVersion` de `@tauri-apps/api/app` (`@tauri-apps/api` est déjà une dépendance ; `core:default` dans `src-tauri/capabilities/default.json` couvre `app:version`). Un build local sans tag affiche `0.0.0` (S-111 ramène `tauri.conf.json` et `Cargo.toml` à `0.0.0`, version tirée du tag en release).
- **Dialogue** : modèle à suivre, `src/lib/components/DropStashDialog.svelte` et `ResetHardDialog.svelte` (fond `backdrop`, `restoreFocus`, Échap, piège de Tab entre les boutons, focus à l'ouverture). `AboutDialog` : icône d'application, nom « Octogit », version (ex. « 1.2.0 », sans `v` ni mot ajouté que la spec n'impose pas), bouton Close ; Échap ferme. Un seul bouton : il garde le focus. Icône : `src-tauri/icons/icon.png` (ou une copie dans `src/` si l'import direct est impossible ; ne pas modifier le fichier d'icône).
- **État partagé** : le dialogue se monte à la racine, `src/App.svelte` (gros fichier : repérer la zone par `git grep -n "Dialog" src/App.svelte`, puis Read avec offset et limit), pour s'ouvrir sur tous les écrans (« Écrans : Tous ») et par-dessus les autres sans bouger la mise en page (principe 6 de `ux.md`). Écoute de l'événement avec le patron de `events.workingTreeChanged.listen` (`src/App.svelte`, vers les lignes 540 et 777), désabonnement au démontage.
- **Menu natif** : aucun menu d'application n'existe (`src-tauri/src/` n'a que `popup_edit_menu`, `crates/platform/src/lib.rs` vers la ligne 558, qui montre le patron `tauri::menu`). À créer dans `crates/platform` (propre à un système) : macOS, entrée « About Octogit » dans le menu Octogit en gardant les menus standard (le menu Edit prédéfini : sans lui Cmd+C, Cmd+V, Cmd+A cessent dans les champs) ; Windows et Linux, un menu d'aide (« Help ») qui contient « About Octogit ». Une fois le menu posé, `app` (`src-tauri/src/lib.rs`, `run()`, vers la ligne 189, `.setup` et `.on_menu_event`) émet un nouvel événement à l'interface quand l'entrée est choisie ; l'événement s'ajoute à `collect_events!` de `builder()` (comme `working_tree::WorkingTreeChanged`), sans charge utile, puis `pnpm gen:bindings`. Garder une fonction pure (identifiant de l'entrée reconnu ou non) testable sans runtime.
- **Mode web (e2e, revue)** : pas de menu natif dans le navigateur. `src/web-bridge.ts` simule déjà le runtime (`invoke`, événements du mode test, paramètres d'adresse documentés en tête du fichier) : y ajouter la réponse du plugin `app` à `getVersion` (version fixée par un paramètre d'adresse, par exemple `?app_version=1.2.0`, `0.0.0` par défaut) et un moyen pour un test de déclencher l'événement d'ouverture ; documenter les deux en tête du fichier, comme les autres paramètres.
- **Plateforme** : le texte de l'interface ne cite pas le système ; rien à passer par `src/lib/modifier.ts`. Pas de raccourci clavier pour ouvrir le dialogue (non demandé).
- **Interface en parallèle** : `UpdateBanner` et `ChangelogDialog` (S-114, S-115) ne sont pas encore là ; ne rien prévoir pour eux.

## Interface à vérifier
- **Écrans et états** : `AboutDialog` (`ux/ecrans/dialogues.md`) : ouvert depuis `History` et depuis `Welcome` (version affichée, icône, Close, Échap ; focus rendu à l'élément précédent à la fermeture)
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`), avec le paramètre de version du mode test et le déclencheur ajoutés par la story (le menu natif n'existe pas dans le navigateur : il se vérifie à la main dans `pnpm tauri dev`)

## Tests à écrire d'abord
- [ ] CA-14 → Vitest `src/lib/components/AboutDialog.test.ts` (patron des tests voisins) : avec `getVersion` simulé à « 1.2.0 », le dialogue affiche « 1.2.0 », le nom « Octogit » et l'icône ; Échap et Close le ferment ; focus sur Close à l'ouverture
- [ ] CA-14 → Vitest au niveau de `App` : l'événement d'ouverture ouvre `AboutDialog` depuis `History` et depuis `Welcome`, et un second événement ne le duplique pas
- [ ] CA-14 → Playwright (`e2e/about.spec.ts`, patron des e2e voisins) : application lancée avec la version 1.2.0 du mode test, le déclencheur ouvre le dialogue, « 1.2.0 » affiché, Échap ferme
- [ ] CA-14 → Rust, `pnpm test:rs` sur le crate qui porte la fonction pure : l'identifiant de l'entrée « About Octogit » est reconnu, tout autre identifiant ne l'est pas
- [ ] CA-14 → vérification manuelle (`pnpm tauri dev`, macOS) : « About Octogit » dans le menu Octogit, Cmd+C, Cmd+V et Cmd+A toujours actifs dans un champ ; sous Windows et Linux par les collègues avec la pré-version (S-111) : menu Help › About Octogit

## Hors périmètre
- Workflow de release, version tirée du tag, installateurs (S-111) ; conservation des releases (S-113) ; crate `update`, `UpdateBanner`, `ChangelogDialog`, vérification des versions (S-114, S-115) ; `DataVersionError` (S-116).
- Raccourcis Ctrl et polices (S-109), Git absent (S-110) ; tout autre menu natif (File, View…) et tout raccourci clavier d'ouverture.
- Lien vers la page de release, notes de version, licence ou crédits dans le dialogue : la spec n'en demande pas.
- `package.json`, `tauri.conf.json` et `Cargo.toml` (la version vient de S-111).

## Documentation à mettre à jour
- README : rien dans « Livraison » ; si le README a une section d'usage ou de lancement où une phrase sur « About Octogit » (version installée) a sa place, l'y ajouter ; sinon aucune.
- `src/web-bridge.ts` (en-tête) : paramètre de version et déclencheur du mode test documentés.
- `.env.example` : aucun changement (aucune variable nouvelle).
- Rattrapage : la section « Livraison » du README (formats, premier lancement, « Publier une release ») est en retard sur `stack.md` ; elle est écrite par S-111, ne pas la reprendre ici. Rien d'autre constaté.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/about.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `9b08b12`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 13 fichiers, tests, lint, build, e2e `about.spec.ts` verts ; écarts : menu macOS avec Hide/Show All/Quit en plus, menu Help seul sous Windows/Linux, événement `AboutRequested` dans `src-tauri/src/about.rs` ; menu natif non testé | |
| 1 | reviewer | CA-14 couvert, aucun problème ; menu natif à vérifier à la main (`stories/S-112-revue-1.md`) | validé |
| 1 | run de fin | `pnpm e2e` (840 tests) vert ; `pnpm audit:deps` non lancé (`pnpm-lock.yaml` et `Cargo.lock` inchangés depuis la référence) | |
