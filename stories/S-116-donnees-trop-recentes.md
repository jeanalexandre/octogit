# Story S-116 : compatibilité des données, `DataTooNew` et `DataVersionError`

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-116-donnees-trop-recentes.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-116 (tranche valeur 31)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-9, CA-16
- Jobs servis : J-21
- Revue renforcée : oui (données : purge des anciennes copies `.bak`, refus d'écrire sur un format inconnu)

## Objectif
`store` refuse un `version` supérieur à celui qu'il connaît (`DataTooNew`) sans rien écrire ; `DataVersionError` s'affiche seul à la place de `Welcome` et `History` ; avant chaque migration vers l'avant, `store` copie le fichier en `<nom>.v<n>.bak` (4 copies gardées par fichier) ; une version plus ancienne relit des données de même format, passphrase comprise.

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-9** : Étant donné la version 1.3.0 installée avec des profils, des règles, des dépôts récents, des préférences et une passphrase SSH enregistrée, et un format de données inchangé depuis la version 1.2.0, quand j'installe l'installateur de la version 1.2.0 pris dans sa release, alors la version 1.2.0 se lance et retrouve ces profils, règles, dépôts récents, préférences et passphrase, sans aucun réglage à refaire.
- **distribuer-et-mettre-a-jour CA-16** : Étant donné des données d'Octogit écrites par une version plus récente dans un format que la version installée ne connaît pas, quand je lance cette version, alors elle affiche `Data written by a newer version.` et ne s'ouvre pas, et les fichiers de données restent identiques octet pour octet.

Détail de `ux/ecrans/dialogues.md` (`DataVersionError`, 18/12/2026, sans maquette) à respecter : fenêtre seule, quand Octogit ne s'ouvre pas : « Data written by a newer version. », version installée, version qui a écrit les données, `Open release page`, Quit ; rien n'est écrit, ni `Welcome` ni `History` n'apparaissent ; aucun écran avant lui ; état : affichée.

## Décisions de l'humain
### Fiche (21/12/2026)
1. « Version qui a écrit les données » : a (décision de l'humain, 21/12/2026) : afficher le numéro de format des données et celui que la version installée sait lire ; aucun champ ajouté aux fichiers.
2. Une copie `<nom>.v<n>.bak` existe déjà : a (décision de l'humain, 21/12/2026) : remplacer la copie par l'état qui va être migré.

### Après la revue 1
- Mineur 1 (nom du test `one_newer_file_is_enough…` plus large que sa vérification) : traiter (d'office).
- Mineur 2 (commentaire de l'e2e « second pont » : relecture à format égal, pas une version plus ancienne) : traiter (d'office).
- Format ancien non protégé (versions publiées avant S-116 écrasent un format plus récent) : pris en compte (pour information) ; reporté dans `notes-production.md`.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test, données dans un dossier temporaire) ; `pnpm tauri dev` seulement pour la fenêtre réelle et Quit (port 1420, non isolé ; données dans `OCTOGIT_DATA_DIR`, jamais dans le dossier de l'application livrée)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (nouvelle commande, type d'erreur) ; jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs ; aucune couleur nouvelle
- Conventions : composant Svelte `DataVersionError.svelte` dans `src/lib/components/`, nom exact de `ux.md` ; CSS natif propre au composant ; interface en anglais ; icônes Lucide (16 px, trait 1,8 px) ; focus visible, tout au clavier, texte >= 12 px ; types Rust vers TypeScript par `tauri-specta` ; `app` (`src-tauri`) ne contient que commandes et événements, sans logique ; fichiers JSON versionnés par un champ `version`, écriture atomique (fichier temporaire puis renommage), migrations dans `crates/store` seulement, vers l'avant seulement, testées par des fichiers d'exemple ; ouverture d'une adresse par le plugin `opener` appelé depuis `platform` ; `snake_case` en Rust, `camelCase` en TypeScript ; aucune dépendance nouvelle ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; jamais d'appel réel à GitHub dans les tests ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
Sources : `stack.md` (« Données » : évolution du schéma, emplacement ; « Architecture » : découpage), `ux/ecrans/dialogues.md` (`DataVersionError`), `ux.md` (« Direction visuelle » : rayons 7 px, densité, tokens `surface`, `border-strong`, `ink`, `muted`, `danger`, `focus`), `stories/S-112-about-octogit.md` et `stories/S-114-bandeau-de-mise-a-jour.md` (patron du dialogue et de `open_release_page`, déjà livrés).
- **`crates/store/src/lib.rs`** (gros fichier : repérer par `git grep -n "_VERSION\|fn read_\|fn write_" crates/store/src/lib.rs`). Trois fichiers : `repositories.json` (`REPOSITORIES_VERSION` 6, lecture vers la ligne 143), `preferences.json` (7, vers 342), `profiles.json` (2, vers 478). Aujourd'hui une version inconnue, supérieure comprise, est lue comme « vide » (`Some(2..=6)`, `matches!(file.version, 1..=…)`) et le prochain `set_*` écrase le fichier : à remplacer. Ajouter une erreur `DataTooNew` (fichier, version lue, version connue) ; une méthode du `Store` (par exemple `check_compatibility`) examine les trois fichiers sans rien écrire et rend l'erreur si l'un d'eux a un `version` supérieur à celui connu ; chaque écriture (`write_repositories`, `write_preferences`, `set_profiles`) refuse aussi, par la même erreur, d'écrire sur un fichier de version supérieure, pour qu'aucun chemin ne l'écrase. Fichier absent, JSON illisible ou `version` absent : comportement actuel inchangé (vide). Les tests existants avec `"version": 999` (vers les lignes 655, 1030, 1188) attendent « vide » : à réécrire selon le nouveau comportement.
- **Copies `.bak`** : avant l'écriture qui remplace un fichier de version `n` inférieure à la courante, copie en `<nom>.v<n>.bak` dans le même dossier (par exemple `profiles.v1.bak`), puis les 4 plus récentes (plus grand `n`) sont gardées par fichier, la plus ancienne supprimée (`stack.md`). Copie faite avant le renommage atomique ; si la copie échoue, l'écriture n'a pas lieu. Un fichier déjà à la version courante n'est pas copié. Aucune autre suppression de fichier. Les migrations restent vers l'avant, aucune restauration automatique (restaurer un `.bak` se fait à la main).
- **CA-9 (version plus ancienne relit des données de même format)** : à vérifier plutôt qu'à construire. Les `version` ne bougent que si le format change (constantes ci-dessus) ; l'écriture d'une version qui ne change pas le format ne doit rien ajouter ni retirer ; la passphrase est dans le trousseau, hors des fichiers (`KEYCHAIN_SERVICE = "Octogit SSH passphrase"` dans `crates/platform/src/lib.rs`, vers la ligne 715) : ce nom ne doit pas changer. Les champs inconnus d'un fichier de même version sont ignorés à la lecture (pas de `deny_unknown_fields`).
- **`app`** (`src-tauri/src/`) : une commande de contrôle des données au lancement (nouveau module sur le modèle de `about.rs` ou dans `commands.rs`) qui appelle le contrôle du `Store` sur `octogit_platform::data_dir()` et rend, pour l'interface, soit « rien », soit une vue sérialisable de l'erreur (voir « Décisions de l'humain » 1 pour son contenu) avec la version installée (`app.package_info().version`). Enregistrer dans `collect_commands!` de `builder()` (`src-tauri/src/lib.rs`, vers la ligne 65) et exposer dans le pont de test (`src-tauri/examples/octogit-bridge.rs`, et `vite.config.ts` si les commandes y sont listées). Régénérer `src/lib/bindings.ts`. Une commande Quit qui ferme l'application (`app.exit(0)`), elle aussi au pont de test (le pont n'a pas de fenêtre : un faux journal ou un code de sortie suffit, comme `open_release_page` avec `OCTOGIT_FAKE_OPEN_LOG`). `Open release page` : `open_release_page(url)` de S-114 avec `https://github.com/jeanalexandre/octogit/releases/latest` (préfixe `…/releases/` déjà accepté : ne pas élargir la restriction ; aucun appel réseau).
- **`src/App.svelte`** (gros fichier : repérer par `git grep -n "onMount" src/App.svelte` ; le chargement initial est le `onMount` asynchrone vers la ligne 2117, qui lit thème, récents, profils puis `getLaunchState`) : appeler le contrôle des données avant toute autre commande ; s'il rend une erreur, afficher `DataVersionError` seul (ni `Toolbar`, ni `Welcome`, ni `History`, ni bandeaux, aucune autre commande de lecture ou d'écriture lancée) ; sinon le démarrage actuel, inchangé. Attention : tout appel à une commande qui écrit (récents, préférences) avant le contrôle est un défaut. La minuterie de mise à jour de Rust (`update::spawn_timer`) n'écrit rien : inchangée.
- **`src/lib/components/DataVersionError.svelte`** (nouveau) : écran plein (pas un dialogue modal sur un autre écran) ; texte exact « Data written by a newer version. » ; version installée ; version qui a écrit les données (voir « Décisions de l'humain » 1) ; boutons `Open release page` et Quit ; focus initial sur `Open release page` ; tout au clavier. Patron visuel : `src/lib/components/AboutDialog.svelte`.
- **Mode web** : `src/web-bridge.ts` (en-tête documentaire) : le pont lit le dossier de données de `OCTOGIT_DATA_DIR` ; pour les captures et les e2e, un fichier de version supérieure y est écrit par le test ou le jeu d'exemple versionné (`fixtures/`).
- **Tests d'interface** : patron de `src/lib/components/AboutDialog.test.ts` et `src/App.test.ts` ; e2e : patron de `e2e/about.spec.ts` et `e2e/update-banner.spec.ts`, `e2e/helpers.ts`.

## Interface à vérifier
- **Écrans et états** : `DataVersionError` (`ux/ecrans/dialogues.md`) : affichée, seule (ni `Toolbar`, ni `Welcome`, ni `History`, ni bandeau derrière) ; démarrage normal (données à la version courante) : `Welcome` ou `History` comme avant
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`), avec un dossier de données dont un fichier a un `version` supérieur ; Quit et la fenêtre réelle ne se voient que dans `pnpm tauri dev`

## Tests à écrire d'abord
- [ ] CA-16 → Rust, `pnpm test:rs -p octogit-store` : pour chacun des trois fichiers, `version` supérieur : le contrôle rend `DataTooNew` (fichier, version lue, version connue) ; tentative d'écriture (`set_*`, `record_opened`, `set_profiles`) refusée par la même erreur ; contenu du fichier identique octet pour octet, aucun fichier ajouté (ni `.bak`, ni temporaire) ; un seul fichier trop récent suffit ; versions courante et inférieure, fichier absent, JSON illisible : pas d'erreur
- [ ] CA-9 → Rust, `pnpm test:rs -p octogit-store` : données à la version courante (profils avec règles, récents, préférences) relues à l'identique après une écriture sans changement de format, mêmes clés et mêmes champs ; fichiers d'exemple versionnés des versions précédentes migrés vers l'avant sans perdre de champ connu ; aucun `.bak` pour un fichier déjà à la version courante
- [ ] CA-9 → Rust, `pnpm test:rs -p octogit-platform` : le nom du service du trousseau (`Octogit SSH passphrase`) et la forme de l'entrée (service, clé de la passphrase) sont ceux d'avant, épinglés par un test
- [ ] CA-9 → Rust, `pnpm test:rs -p octogit-store` : avant une migration vers l'avant, copie `<nom>.v<n>.bak` identique à l'octet près au fichier quitté ; plus de 4 copies pour un fichier : la plus ancienne supprimée, les 4 plus récentes gardées, les autres fichiers non touchés ; échec de la copie (dossier non inscriptible simulé) : fichier d'origine intact ; cas d'une copie déjà présente selon « Décisions de l'humain » 2
- [ ] CA-16 → Rust `pnpm test:rs -p octogit-app` (ou le crate de `src-tauri`) : la commande de contrôle rend « rien » sur des données courantes et l'erreur, avec la version installée, sur un fichier trop récent, sans rien écrire
- [ ] CA-16 → Vitest `src/lib/components/DataVersionError.test.ts` : texte exact « Data written by a newer version. », version installée et version des données affichées, `Open release page` appelle la commande d'ouverture avec `https://github.com/jeanalexandre/octogit/releases/latest`, Quit appelle la commande de sortie, focus initial, Tab reste dans l'écran
- [ ] CA-16 → Vitest au niveau de `App` : contrôle en erreur : `DataVersionError` seul, aucune autre commande de lecture ni d'écriture appelée (`getLaunchState`, récents, préférences…) ; contrôle sans erreur : démarrage inchangé
- [ ] CA-16 → Playwright `e2e/data-version-error.spec.ts` : dossier de données temporaire avec un fichier de version supérieure : l'écran s'affiche avec le texte exact, ni `Welcome` ni `History` ni `Toolbar` dans la page, fichiers de données identiques octet pour octet après affichage, `Open release page` écrit l'adresse dans le journal du faux ouvreur, Quit enregistré ; contrôle : mêmes données à la version courante : `Welcome` s'affiche
- [ ] CA-9 → Playwright `e2e/data-version-error.spec.ts` (ou `e2e/data-downgrade.spec.ts`) : données écrites par le pont (profils, règles, récents, préférences) puis relancées avec un second pont sur le même dossier : tout est retrouvé sans réglage ; la passphrase dans le faux trousseau de fichier du pont est relue

## Hors périmètre
- `AboutDialog` (S-112) ; workflow de release, notes, `CHANGELOG.md` comme source (S-111) ; conservation des releases et retrait (S-113) ; crate `update`, `UpdateBanner`, `ChangelogDialog`, vérification des versions (S-114, S-115).
- Retour à une version précédente par l'application, restauration automatique d'un `.bak` : exclus (non-objectif) ; restaurer à la main reste la seule voie.
- Migrations descendantes, changement de format des fichiers, nouveau champ de version dans les fichiers (hors décision 1), fichier JSON illisible (comportement actuel gardé).
- Message en cas d'échec de vérification des versions ; installation, téléchargement.
- `stack.md`, `ux.md`, `ux/` (déjà à jour) ; toute dépendance nouvelle.

## Documentation à mettre à jour
- `CHANGELOG.md` : une entrée en français sous « Unreleased » (story visible) : une version qui rencontre des données écrites par une version plus récente affiche « Data written by a newer version. » et ne s'ouvre pas, sans toucher aux fichiers ; copies `.v<n>.bak` gardées avant une migration.
- `README.md` : section « Données » : `version` de chaque fichier, refus d'un format plus récent (`DataTooNew`, écran `DataVersionError`, rien n'est écrit), copies `<nom>.v<n>.bak` avant chaque migration (4 gardées par fichier) et restauration à la main pour revenir à un ancien build ; mention dans « Installer » ou « Conservation des releases » que réinstaller une version plus ancienne garde les données quand le format n'a pas changé.
- `.env.example` : aucun changement (pas de variable nouvelle).
- Rattrapage : `README.md` « Données » décrit encore (ligne `profiles.json`, section « Profils ») une version inconnue sans l'erreur ; l'aligner. Aucun autre retard constaté dans `README.md` ni `.env.example`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/data-version-error.spec.ts`, `pnpm e2e e2e/about.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `3efd2f6`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; 18 fichiers ; vérifications vertes ; rouge non constaté sur Rust et e2e | — |
| 1 | reviewer (opus) | 2 mineurs, 1 pour information | validé |
| 2 | dev | terminé ; 2 fichiers (renommage du test, commentaire e2e) ; vérifications vertes | — |
| 2 | reviewer (opus) | mineurs levés, aucun problème | validé |
| fin | run de fin | `pnpm e2e` (867 tests) vert ; audit non lancé (aucun verrou modifié) | — |
