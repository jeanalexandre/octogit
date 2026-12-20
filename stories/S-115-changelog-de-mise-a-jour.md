# Story S-115 : `ChangelogDialog`, « What's new » du bandeau

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-115-changelog-de-mise-a-jour.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-115 (tranche valeur 30)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-4 (changelog), CA-12 ; CA-15 (partie changelog)
- Jobs servis : J-20
- Revue renforcée : non

## Objectif
`UpdateBanner` gagne « What's new », qui ouvre `ChangelogDialog` : les changelogs de toutes les versions stables publiées depuis l'installée (la plus récente d'abord), texte identique à celui de la page de chaque release, dans une zone de 240 px au plus puis défilement, avec `Open release page` et Close, par-dessus l'écran sans bouger la mise en page.

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-4 (partie changelog)** : Étant donné la version 1.2.0 installée et une release stable 1.3.0 publiée, quand je lance Octogit, alors il affiche que la version 1.3.0 est disponible, avec un changelog dont le texte est identique à celui de la page de la release 1.3.0.
- **distribuer-et-mettre-a-jour CA-12** : Étant donné la version 1.2.0 installée et les releases stables 1.2.1 puis 1.3.0 publiées, quand la notification s'affiche, alors elle montre les changelogs de 1.3.0 puis de 1.2.1, dans cet ordre, et pas celui de 1.2.0 ; au-delà de la hauteur maximale de la zone, le texte défile.
- **distribuer-et-mettre-a-jour CA-15 (partie changelog)** : Étant donné la version 1.2.0 installée et la release 1.3.0 retirée des releases GitHub ou repassée en pré-version, alors Octogit n'en affiche aucune notification ni aucun changelog.

Détail de `ux/ecrans/dialogues.md` (`ChangelogDialog`, 18/12/2026, sans maquette) et de `ux/ecrans/communs.md` (`UpdateBanner`) à respecter : « What's new » dans le bandeau ouvre le dialogue par-dessus l'écran, sans bouger la mise en page (principe 6) ; versions de la plus récente à la plus ancienne ; zone de 240 px de haut au plus, puis défilement interne ; `Open release page`, Close (Échap) ; états : une version · plusieurs versions · défilement ; tous les écrans.

## Décisions de l'humain
### Fiche (20/12/2026)
1. Texte du changelog : brut ou Markdown rendu : option b (20/12/2026). Markdown rendu avec une bibliothèque de rendu et de nettoyage du HTML. Cela ajoute une dépendance hors de la liste de `stack.md` : amendement de `stack.md` (`/ksm:stack`) requis avant la boucle de S-115, choix de la bibliothèque compris.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test) ; `pnpm tauri dev` seulement pour l'ouverture réelle du navigateur (port 1420, non isolé)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (type `UpdateView` étendu) ; jamais édité à la main
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs ; aucune couleur nouvelle
- Conventions : composant Svelte `ChangelogDialog.svelte` dans `src/lib/components/`, nom exact de `ux.md` ; CSS natif propre au composant ; interface en anglais ; icônes Lucide (16 px, trait 1,8 px) ; focus visible, tout au clavier, texte >= 12 px ; types Rust vers TypeScript par `tauri-specta` ; `app` (`src-tauri`) ne contient que commandes et événements, sans logique ; ouverture d'une adresse par le plugin `opener` appelé depuis `platform` ; `snake_case` en Rust, `camelCase` en TypeScript ; aucune dépendance de plus sans décision (voir « Décisions de l'humain ») ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; jamais d'appel réel à GitHub dans les tests ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
Sources : `stories/S-114-bandeau-de-mise-a-jour.md` (crate `update`, `UpdateBanner`, commandes, pont de test : S-114 les crée, rien n'est encore dans le code), `ux/ecrans/dialogues.md` (`ChangelogDialog`), `ux/ecrans/communs.md` (`UpdateBanner`), `ux.md` (principe 6 ; « Direction visuelle » : rayons 7 px, densité, tokens `surface`, `border-strong`, `ink`, `muted`, `link`, `focus`).
- **Crate `update`** (créé par S-114, `crates/update`) : la liste des releases est déjà lue et filtrée (brouillons et pré-versions écartés, tags lus par `semver`). Étendre la sortie : au lieu de la seule release la plus récente, rendre aussi toutes les releases stables strictement supérieures à la version installée, de la plus récente à la plus ancienne, chacune avec version, adresse de sa page (`html_url`) et texte du changelog (champ `body` de l'API, rendu tel quel, sans retouche). Corps absent ou `null` : texte vide. La version installée et les plus anciennes n'y sont pas. Fonction pure testable sans réseau, comme en S-114. Les erreurs rendent toujours « rien », sans bruit.
- **`app`** : la commande de vérification de S-114 (`src-tauri/src/update.rs`) et sa vue `UpdateView` (version, adresse de la page) s'étendent d'une liste ordonnée de versions (`version`, `notes`, éventuellement l'adresse de chaque page) ; ajout non cassant : le bandeau de S-114 garde ses champs. Régénérer `src/lib/bindings.ts` (`pnpm gen:bindings`). Pas de nouvelle commande : `Open release page` du dialogue appelle `open_release_page(url)` de S-114 avec l'adresse de la release la plus récente (restriction à `https://github.com/jeanalexandre/octogit/releases/…` déjà là).
- **Pont de test** : `src-tauri/examples/octogit-bridge.rs` et `vite.config.ts` exposent déjà la commande ; rien à ajouter. Le serveur d'exemple des tests fixe les `body` des releases (`?releases_url=` de S-114).
- **Interface** : `src/lib/components/UpdateBanner.svelte` (S-114) : ajouter « What's new » (bouton, entre le texte et `Open release page`, `onwhatsnew` en propriété) ; hauteur du bandeau inchangée (`--banner-h` sans variation). `src/lib/components/ChangelogDialog.svelte` (nouveau) : modèle `src/lib/components/AboutDialog.svelte` (fond `.backdrop` en `position: fixed`, `z-index: 100`, `restoreFocus`, `role="dialog"` et `aria-modal`, Échap ferme, piège de Tab) ; deux boutons (`Open release page`, Close) donc piège de Tab entre eux ; titre « What's new » ; une section par version (intitulé de version puis texte), zone de contenu `max-height: 240px` et `overflow-y: auto`, atteignable au clavier (`tabindex="0"`, focus visible) pour défiler ; la mise en page dessous ne bouge pas (dialogue en `fixed`, rien dans le flux). Le texte est inséré comme texte (jamais en HTML) : le corps vient d'un tiers.
- **`src/App.svelte`** (gros fichier : repérer par `git grep -n "aboutOpen" src/App.svelte` : import vers la ligne 70, état vers 527, rendu vers 2833 ; `git grep -n "UpdateBanner" src/App.svelte` pour le montage de S-114) : état `changelogOpen`, ouvert par « What's new », fermé par Close ou Échap ; monter `ChangelogDialog` à côté d'`AboutDialog`. Si le bandeau est fermé (×) ou disparaît à une vérification, le dialogue ouvert reste jusqu'à Close. Les versions affichées sont celles de la dernière vérification.
- **Tests d'interface** : patron de `src/lib/components/AboutDialog.test.ts`, `src/lib/components/OperationBanner.test.ts` et `src/App.test.ts` ; e2e : patron de `e2e/about.spec.ts` et `e2e/update-banner.spec.ts` (S-114), `e2e/helpers.ts`.

## Interface à vérifier
- **Écrans et états** : `UpdateBanner` avec « What's new » (`ux/ecrans/communs.md`) · `ChangelogDialog` (`ux/ecrans/dialogues.md`) : une version · plusieurs versions (1.3.0 puis 1.2.1) · défilement (texte plus haut que 240 px) · fermé (rien ne bouge derrière), ouvert sur `History` et sur `Welcome`
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (minimum de `stack.md`)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`), avec `?app_version=1.2.0&releases_url=<serveur d'exemple>&update_interval_ms=<ms>` ; l'ouverture réelle du navigateur ne se voit que dans `pnpm tauri dev`

## Tests à écrire d'abord
- [ ] CA-4 (changelog), CA-12, CA-15 → Rust, `pnpm test:rs -p octogit-update` : serveur HTTP local d'exemple ; 1.2.1 et 1.3.0 stables, installée 1.2.0 : versions rendues dans l'ordre 1.3.0 puis 1.2.1, sans la 1.2.0, texte de chaque `body` rendu identique à l'octet près ; brouillon ou pré-version exclus de la liste ; 1.3.0 retirée : aucune entrée 1.3.0 ; `body` absent : texte vide ; installée égale : liste vide
- [ ] CA-4, CA-12 → Vitest `src/lib/components/ChangelogDialog.test.ts` : une version et plusieurs versions (ordre), texte identique inséré comme texte (une balise HTML dans le corps s'affiche telle quelle), zone limitée à 240 px et défilante, `Open release page` appelle `onopen`, Close et Échap appellent `onclose`, Tab reste dans le dialogue
- [ ] CA-4, CA-12 → Vitest `src/lib/components/UpdateBanner.test.ts` : « What's new » présent, appelle `onwhatsnew` ; toujours aucun bouton d'installation ni de réglage
- [ ] CA-4, CA-12, CA-15 → Vitest au niveau de `App` : « What's new » ouvre le dialogue avec les versions de la vérification ; Close le ferme et rend le focus ; release retirée à la vérification suivante : plus de changelog de cette version
- [ ] CA-4, CA-12, CA-15 → Playwright `e2e/update-changelog.spec.ts` : serveur HTTP local par test ; 1.3.0 seule : dialogue avec son texte, identique à celui servi ; 1.2.1 puis 1.3.0 : ordre 1.3.0, 1.2.1, pas de 1.2.0 ; long texte : zone de 240 px au plus qui défile ; `Open release page` écrit l'adresse de la release la plus récente dans le journal du faux ouvreur ; Close et Échap ferment ; la hauteur du bandeau et la position de la `Toolbar` et de l'écran sont identiques dialogue ouvert et fermé

## Hors périmètre
- Le bandeau lui-même, la lecture des releases, la cadence de 24 h, la fermeture × et l'ouverture de la page (S-114), hors l'ajout du bouton « What's new » et l'extension de `UpdateView`.
- Workflow de release, notes de release, `CHANGELOG.md` comme source (S-111) ; conservation des releases (S-113) ; `AboutDialog` (S-112) ; `DataVersionError` (S-116).
- Téléchargement, installation, réglage, message en cas d'échec de vérification, mémorisation sur disque.
- `stack.md`, `ux.md`, `ux/` (déjà à jour) ; toute autre dépendance.

## Documentation à mettre à jour
- `CHANGELOG.md` : une entrée en français sous « Unreleased » (story visible) : « What's new » dans le bandeau de mise à jour ouvre les changelogs des versions publiées depuis l'installée.
- `README.md` : compléter la section de vérification des versions ajoutée par S-114 : « What's new » affiche les changelogs de toutes les versions stables publiées depuis l'installée, de la plus récente à la plus ancienne.
- `.env.example` : aucun changement (pas de variable ni de paramètre d'adresse nouveau).
- `src/web-bridge.ts` (en-tête) : aucun changement.
- Rattrapage : aucun retard constaté à ce jour dans `README.md` ni `.env.example` hors ce que S-114 ajoute (`crates/update`, `OCTOGIT_RELEASES_URL`, `?releases_url=`, `?update_interval_ms=`) ; si S-114 est validée avant cette story, vérifier qu'ils y sont.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/update-changelog.spec.ts`, `pnpm e2e e2e/update-banner.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
