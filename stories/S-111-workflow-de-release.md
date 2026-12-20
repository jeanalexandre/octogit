# Story S-111 : Workflow de release (trois installateurs depuis un tag)

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-111-workflow-de-release.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-111 (tranche valeur 29)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-1, CA-2, CA-3 (vérification sur les trois systèmes)
- Jobs servis : J-19
- Revue renforcée : oui (déploiement : workflow de release GitHub Actions qui publie les installateurs)

## Objectif
Un tag `vX.Y.Z` déclenche un workflow GitHub Actions qui écrit la version du tag dans `tauri.conf.json` et `Cargo.toml`, construit `.dmg` (macOS puces Apple), `.exe` NSIS (Windows x64) et `.deb` (Ubuntu x64), et les attache à une release avec le changelog et les étapes de premier lancement de chaque système ; un build local sans tag garde `0.0.0`.

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-1** : Étant donné une version publiée, quand j'ouvre sa page de release GitHub sans être connecté à GitHub, alors elle propose exactement un installateur pour macOS sur puces Apple, un pour Windows x64 et un pour Linux x64, tous trois téléchargeables, le changelog de cette version, et pour chacun des trois systèmes les étapes pour autoriser le premier lancement de l'installateur non signé.
- **distribuer-et-mettre-a-jour CA-2** (modifié le 18/12/2026) : Étant donné une machine de chaque système couvert (macOS sur puces Apple, Windows x64, Linux x64) où Octogit n'est pas installé et où aucun outil de compilation n'est présent, quand j'y lance l'installateur de ce système pris dans la release en suivant seulement les étapes de premier lancement de CA-1, alors Octogit s'installe, se lance et affiche `Welcome` comme en `specs/demarrer-un-depot.md` : sur macOS, CA-1 (Git installé) ou CA-20 (Git absent) ; sous Windows x64 et Linux x64, CA-1 et CA-31 (Git installé) ou CA-27 (Git absent).
- **distribuer-et-mettre-a-jour CA-3** : Étant donné Octogit installé depuis la release sur chacun des trois systèmes, alors les parcours de bout en bout des autres specs de `specs/` passent sur chaque système, avec les mêmes écrans et les mêmes gestes, sauf les écarts propres à un système fixés par ces specs.

Vérification de CA-2 et CA-3 : à la main par les collègues sur une pré-version, sous Windows et Ubuntu (exception de `stack.md`, « Exigences avant de clore une story ») ; sous macOS, CA-2 se vérifie aussi à la main sur une machine sans outil de compilation. La story ne se clôt pas sur un test automatique de ces deux critères, mais sur les tests de « Tests à écrire d'abord » et sur la liste de vérification manuelle livrée dans le README.

## Décisions de l'humain
### Fiche (20/12/2026)
1. État de la release créée par le workflow : a) toujours en pré-version, promue en stable à la main après la vérification des collègues, à documenter dans le README (décision de l'humain, S-111.1, 20/12/2026)
2. Origine du changelog : a) `CHANGELOG.md` versionné, dont le workflow extrait la section de la version et échoue si elle manque. Précision de l'humain : les agents (`dev`) documentent leurs changements dans ce `CHANGELOG.md` à chaque story (décision de l'humain, S-111.2, 20/12/2026)
3. Actions tierces dans le workflow : a) aucune, seulement `actions/*`, shell et `gh` (décision de l'humain, S-111.3, 20/12/2026)
### Bilan du lot (valeur 29)
- S-111.4 : b) monter `serde_json` à 1.0.157 ou plus (RUSTSEC-2026-0650, -0649, -0659) par une story ajoutée au plan avec `/ksm:plan` (décision de l'humain, 20/12/2026).
- S-111.5 : a) ajouter la consigne « `dev` documente ses changements dans `CHANGELOG.md` à chaque story » à `stack.md` par un amendement `/ksm:stack`, avant la tranche suivante (décision de l'humain, 20/12/2026).

### Après la revue 1
1. Mineur 6 (message d'échec « seulement Unreleased » non vérifié) : traiter, passage 2 (d'office)

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : aucun (le workflow ne se lance qu'à distance ; les scripts qu'il appelle se testent par Vitest)
- Fichiers générés : aucun touché par la story (`src/lib/bindings.ts`, par `pnpm gen:bindings`, n'est jamais édité à la main)
- Conventions : tests Vitest sous `src/` (comme `src/livraison.test.ts`) ; sortie des tests : échecs et résumé seulement (drapeaux portés par les scripts de `package.json`) ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; installateurs non signés, aucun secret de signature, aucun plugin `updater` de Tauri ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
Source : `stack.md` (« Livraison », « Numéro de version », « CI », « Exécution des agents », « Écarts et ADR »), `adr/0001-workflow-de-release-par-story.md`.
- **Forme livrée** : un installateur par système, par `pnpm tauri build` : macOS `Octogit.app` dans un `.dmg` (puces Apple, `aarch64`, macOS 13 minimum, signature ad hoc `signingIdentity: "-"` déjà en place) ; Windows x64 `.exe` NSIS ; Linux x64 `.deb` pour Ubuntu 22.04+. Exactement trois fichiers attachés à la release (CA-1) : ni `.app.tar.gz`, ni `.sig`, ni `.msi`, ni `.AppImage`, ni `.rpm`.
- **Version** : le tag `vX.Y.Z` est la seule source. Un script du repo (`scripts/`, Node, sans dépendance, testable par Vitest) refuse un tag qui n'a pas la forme `vX.Y.Z`, retire le `v` et écrit la version dans `src-tauri/tauri.conf.json` (champ `version`) et dans le `Cargo.toml` racine (`[workspace.package] version`, dont `src-tauri/Cargo.toml` hérite). Le workflow l'appelle avant `pnpm tauri build`. Sans tag, les deux fichiers du repo valent `0.0.0` (aujourd'hui `0.1.0` dans les deux : les ramener à `0.0.0`). `package.json` (`0.1.0`) n'est pas cité par `stack.md` : ne pas y toucher. `Cargo.lock` porte les versions des crates du workspace : le job le modifie dans son checkout seulement ; ne pas passer `--locked` à la compilation de release, et régénérer `Cargo.lock` dans le repo avec la version `0.0.0`.
- **Workflow** : `.github/workflows/release.yml` (dossier à créer ; `.github/dependabot.yml` existe seul aujourd'hui). Déclencheur : tags `v*.*.*`. Un job par système : `macos-14` (puces Apple), `windows-latest` (x64), `ubuntu-22.04` (une `.deb` construite sur 22.04 reste installable sur les versions plus récentes). Chaque job : récupère le tag, installe Node 26.13.0 (`.nvmrc`), pnpm 12.18.0 (`npm i -g pnpm@12`, corepack ne lance pas pnpm 12), la chaîne Rust de `rust-toolchain.toml` (installée par `rustup`), les prérequis système de Tauri 2 sous Ubuntu (liste du README, « Prérequis » : `libwebkit2gtk-4.1-dev`, `build-essential`, `curl`, `wget`, `file`, `libxdo-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `libdbus-1-dev`, `pkg-config`), `pnpm install`, écrit la version, lance `pnpm tauri build` pour son seul format (`--bundles dmg`, `nsis` ou `deb`), puis dépose l'installateur comme artefact du workflow. Ne pas modifier `bundle.targets` de `tauri.conf.json` de façon à casser `src/livraison.test.ts` (« cible le .dmg et l'app », ligne 126) : garder `app` et `dmg` ou mettre ce test à jour avec la même exigence pour macOS.
- **Publication atomique** : un dernier job (`needs` les trois) télécharge les trois artefacts et crée la release d'un coup, pour qu'aucune release ne paraisse avec un installateur manquant (CA-1). Permissions du workflow : `contents: write` seulement. Les étapes de conservation (supprimer les anciens installateurs) sont en S-113, dans un second workflow déclenché par `release: published` (décision de l'humain, S-113.2) : ne rien écrire pour elles. Aucun e2e dans le workflow (`stack.md`, « Tests de bout en bout »).
- **État de la release** (décision 1) : la release est toujours créée en pré-version (`gh release create --prerelease`) ; l'humain la promeut en stable à la main après la vérification des collègues (documenté dans le README).
- **Changelog** (décision 2) : `CHANGELOG.md` à la racine, versionné, à créer. Format : une section `## Unreleased` en tête, puis une section par version `## X.Y.Z` (sans `v`). À chaque story, `dev` y ajoute ses changements sous « Unreleased » (consigne propre au projet, voir « Documentation à mettre à jour »). À la release, l'humain renomme « Unreleased » en `## X.Y.Z` (version du tag) avant de poser le tag. Un script (`scripts/`, Node, testable) extrait la section de la version du tag et échoue (code non nul, message clair) si elle manque ou est vide ; le workflow l'appelle avant tout build, pour échouer tôt, puis passe le texte au script de notes.
- **Aucune action tierce** (décision 3) : le workflow n'emploie que `actions/*`, du shell et `gh`.
- **Notes de release** : un script (`scripts/`, Node, testable) assemble le corps de la release : le changelog de la version (extrait de `CHANGELOG.md`), puis une section par système avec les étapes de premier lancement. Contenu de départ, repris du README (« Premier lancement ») : macOS : Réglages Système › Confidentialité et sécurité › « Ouvrir quand même » après une première tentative (macOS 15 et plus), clic droit › Ouvrir pour macOS 13 et 14 ; Windows : SmartScreen demande une confirmation au premier lancement (« Plus d'infos » puis « Exécuter quand même ») ; Ubuntu : le `.deb` s'installe par `sudo apt install ./<fichier>.deb` ou par double-clic dans le gestionnaire de logiciels. Les notes s'en tiennent à ces lignes (spec : pas de documentation pour des tiers). Les prérequis (Git, OpenSSH) ne sont pas répétés dans les notes.
- **Icônes de S-64 pour chaque système** : `src-tauri/icons/` contient aujourd'hui `32x32.png`, `128x128.png`, `128x128@2x.png`, `icon.png`, `icon.icns` ; `assets/icons/octogit.ico` existe mais n'est pas embarqué (S-64 : « macOS seul »). L'`.exe` NSIS demande un `.ico` : copier `assets/icons/octogit.ico` tel quel en `src-tauri/icons/icon.ico` et l'ajouter à `bundle.icon` de `tauri.conf.json` ; le `.deb` prend les PNG déjà listés. `src/livraison.test.ts` (« livraison : icône d'application ») couvre `.icns` et PNG : y ajouter l'`.ico` identique octet pour octet, sans casser les tests existants. Mettre à jour le README (« Organisation du repo », `assets/icons/`) en conséquence.
- **Fichiers de livraison existants** : `scripts/check-bundle.sh` (macOS seul : monte le `.dmg`, lit `version` de `tauri.conf.json`, nom `Octogit_<version>_aarch64.dmg`) reste valable avec `0.0.0` ; ses tests sont dans `src/livraison.test.ts` et montent de vrais `.dmg`.
- **Aucune dépendance Rust ni JavaScript nouvelle** : scripts Node standard seulement, pas de parseur YAML (les tests du workflow lisent le texte du fichier).
- **Hors de portée de l'agent** : le workflow ne peut pas être exécuté ici ni sur GitHub par `dev`. Les tests vérifient les scripts et la forme du fichier ; le premier vrai run est le tag d'une pré-version posé par l'humain (voir « Terminé quand »).

## Tests à écrire d'abord
- [ ] CA-1 → test Vitest de `.github/workflows/release.yml` (lecture du texte) : déclenchée par des tags `v*.*.*` seulement ; trois jobs de build (`macos-14`, `windows-latest`, `ubuntu-22.04`) ; `--bundles dmg`, `nsis` et `deb` présents, aucun autre format ; `contents: write` seul droit ; un job de publication qui dépend des trois et n'attache que le `.dmg`, le `.exe` et le `.deb` ; aucune étape e2e ni signature
- [ ] CA-1 → test Vitest du script de version : `v1.3.0` écrit `1.3.0` dans les deux fichiers (copies temporaires), `1.3`, `v1.3.0-rc.1`, `1.3.0` sans `v` et un tag vide sont refusés sans rien écrire ; les deux fichiers du repo valent `0.0.0`
- [ ] CA-1 → test Vitest du script de notes : le corps contient le changelog donné, puis une section macOS, une Windows, une Ubuntu, chacune avec ses étapes de premier lancement ; un changelog vide ou manquant échoue
- [ ] CA-1 → test Vitest du script d'extraction du changelog (fichier temporaire) : pour `v1.3.0`, renvoie le texte de la section `## 1.3.0` seulement (ni `Unreleased`, ni les autres versions) ; section absente, vide ou seulement `Unreleased` : échec avec message ; la section « Unreleased » n'est jamais prise pour une version
- [ ] CA-1 → test Vitest de `CHANGELOG.md` du repo : existe à la racine et commence par une section `## Unreleased`
- [ ] CA-1 → test Vitest du workflow (ajout) : lance l'extraction du changelog avant les builds, crée la release avec `--prerelease`, n'utilise aucune action hors `actions/*` (aucune ligne `uses:` d'un autre propriétaire)
- [ ] CA-2 → test Vitest dans `src/livraison.test.ts` : `src-tauri/icons/icon.ico` identique à `assets/icons/octogit.ico` et listé dans `bundle.icon` ; `tauri.conf.json` ne déclare ni `updater` ni clé de signature (test existant conservé)
- [ ] CA-2 → vérification manuelle : liste de contrôle du README (section « Publier une release ») jouée sur chaque système par les collègues sur la pré-version : installateur pris dans la release, étapes de premier lancement seules, `Welcome` affiché (CA-1/CA-31 ou CA-27 sous Windows et Linux ; CA-1 ou CA-20 sous macOS), aucun outil de compilation présent
- [ ] CA-3 → vérification manuelle : parcours de bout en bout des autres specs joué sur les trois systèmes depuis la pré-version, écarts propres à un système exceptés

## Hors périmètre
- `AboutDialog` (S-112), conservation des releases et procédure de retrait d'une version défectueuse (S-113), crate `update`, `UpdateBanner`, `ChangelogDialog`, vérification des versions (S-114 et S-115), `DataTooNew` (S-116).
- Signature, notarisation, plugin `updater` de Tauri, Mac Intel, Linux ARM, AppImage, `.rpm`, `.msi`, publication dans Homebrew, winget, apt ou Flathub.
- Les e2e ou `pnpm test` dans le workflow ; toute autre CI (Dependabot et le reste restent à l'humain, ADR 0001).
- Toute modification de `src/` hors `src/livraison.test.ts`, de `crates/` et de `src-tauri/src/`.
- Poser un tag, pousser sur GitHub ou créer une release : l'humain seul.
- Promotion de la pré-version en stable : à la main par l'humain, non automatisée.

## Documentation à mettre à jour
- README, section « Livraison » : l'introduction (« livré en `.dmg` pour puces Apple ») passe aux trois installateurs (`.dmg`, `.exe` NSIS, `.deb`) ; « Construire » : formats par système (`--bundles`), emplacements des installateurs sous `target/release/bundle/`, `scripts/check-bundle.sh` reste pour macOS ; « Installer » et « Premier lancement » : une entrée par système (macOS déjà écrit ; Windows SmartScreen ; Ubuntu `apt install ./….deb`) ; « Publier une release (manuel…) » à réécrire : tag `vX.Y.Z` posé et poussé par l'humain, le workflow fait le reste, version tirée du tag (plus de montée manuelle dans `tauri.conf.json` ni `Cargo.toml`), sort de la release (toujours créée en pré-version ; l'humain la promeut en stable à la main après la vérification des collègues : étapes à écrire), avant de poser le tag renommer « Unreleased » de `CHANGELOG.md` en `## X.Y.Z`, liste de vérification manuelle des collègues (CA-2, CA-3) ; la phrase « Aucune automatisation ni CI de release » est supprimée. Sans objet : retrait d'une version défectueuse (S-113).
- README, « Organisation du repo » : ajouter `.github/workflows/` (workflow de release), les scripts de version et de notes, et la ligne `assets/icons/` (`octogit.ico` désormais copié en `icon.ico`).
- `CHANGELOG.md` (à créer à la racine) : section `## Unreleased` en tête, avec l'entrée de cette story (workflow de release, version tirée du tag, icône `.ico`). Consigne pour toutes les stories suivantes : à chaque story, `dev` ajoute ses changements visibles par l'utilisateur sous « Unreleased » ; le README (« Publier une release » ou « Organisation du repo ») la rappelle, et la ligne `CHANGELOG.md` est ajoutée à « Organisation du repo ».
- `.env.example` : aucun changement (aucune variable nouvelle).
- Rattrapage : README et `.env.example` parlent déjà des trois systèmes (S-108 à S-110) ; seule la section « Livraison » et la ligne `assets/icons/` sont en retard. Le README (« Publier une release ») dit de monter la version dans `package.json` : cette étape disparaît ou est précisée selon la décision prise (`package.json` non touché par la story).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build` puis `scripts/check-bundle.sh` (README, « Livraison ») ; les e2e liés au diff par « Tests ciblés » (aucun parcours d'interface touché : `pnpm test:js src/livraison.test.ts` et les tests des scripts nouveaux)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour, dont `CHANGELOG.md` créé avec sa section « Unreleased » et la consigne « chaque story documente ses changements dans `CHANGELOG.md` » écrite dans le README
- [ ] Vérification manuelle (hors `dev`, par l'humain et ses collègues, avant d'annoncer la release) : tag d'une pré-version posé, trois installateurs présents sur la page de release sans connexion GitHub, CA-2 et CA-3 joués sur macOS, Windows et Ubuntu
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `0f28134`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 12 fichiers, release.yml, 3 scripts, icône .ico, README, CHANGELOG ; vérifications vertes ; rouge constaté au niveau du fichier seulement pour `src/release.test.ts` | |
| 1 | reviewer (opus) | 5 bloquants (tests du workflow trop faibles : needs, runner Linux, notes, permissions ; `contents: write` trop large + `persist-credentials`), 1 mineur | à corriger (`stories/S-111-revue-1.md`) |
| 2 | dev | terminé : release.yml (droits `contents: read` au workflow, `write` sur `publish`, `persist-credentials: false`) et `src/release.test.ts` (tests renforcés, 9 tests de mutation) ; vérifications vertes ; rouge non constaté sur les tests de règles de forme et de mutation | |
| 2 | reviewer (opus) | 9 mutations du vrai workflow détectées, problèmes 1 à 5 levés, aucun problème | validé (`stories/S-111-revue-2.md`) |
| fin | run de fin | `pnpm e2e` : 837 passés. `pnpm audit:deps` (lancé : `Cargo.lock` a changé) : rouge, `serde_json` 1.0.154 (RUSTSEC-2026-0650, -0649, -0659), préexistant et hors diff (`Cargo.lock` : seules les cinq versions du workspace changent) ; reporté dans « À décider », ne bloque pas | |
