# Story S-108 : Portage du crate `platform` sur Windows x64 et Linux x64

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-108-portage-du-crate-platform.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-108 (tranche valeur 28)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-3 (partie profils, clés SSH, trousseau, données)
- Jobs servis : J-19, J-11, J-12, J-13
- Revue renforcée : oui (sécurité : passphrases SSH dans trois trousseaux et isolation des identités entre comptes hors de macOS)

## Objectif
Le crate `platform` a une implémentation par système (macOS, Windows x64, Linux x64) choisie à la compilation, de sorte que données, trousseau, OpenSSH et contrôle de Git fonctionnent sur les trois, le workspace compilant et `pnpm test` passant sur macOS.

## Critères d'acceptation
- **specs/distribuer-et-mettre-a-jour CA-3** : Étant donné Octogit installé depuis la release sur chacun des trois systèmes, alors les parcours de bout en bout des autres specs de `specs/` passent sur chaque système, avec les mêmes écrans et les mêmes gestes, sauf les écarts propres à un système fixés par ces specs.

Périmètre de cette story dans CA-3 (du plan) : profils, clés SSH, trousseau, emplacement des données, menu d'édition natif des champs. Les gestes (Ctrl, polices) sont en S-109, Git absent en S-110, l'installateur en S-111. CA-3 n'a pas de test automatique sous Windows et Ubuntu : vérification manuelle (`stack.md`, « Exigences avant de clore une story »).

## Outillage
- Tests ciblés : `pnpm test:rs -p octogit-platform [<filtre>]` (= `cargo test -q`) ; `pnpm test:js <fichier> [-t <nom>]` ; `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm tauri dev` (données dans `OCTOGIT_DATA_DIR`, par défaut `.dev-data/`, jamais le vrai dossier de données) ; `pnpm dev:web` pour l'interface seule sur `http://localhost:1420`
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings`, seulement si un contrat de commande change (aucun attendu)
- Conventions : `snake_case` en Rust, messages d'erreur en anglais ; `platform` est le seul crate, avec `app`, à dépendre de Tauri ; le crate `identity` et `git` n'en dépendent pas ; interface utilisateur en anglais ; aucune dépendance nouvelle : `keyring` (déjà accepté) change seulement de fonctionnalités par système ; jamais d'appel réel à GitHub ni de vrai trousseau dans les tests automatiques ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
- `stack.md`, sections utiles (déjà résumées ici) :
  - Systèmes : macOS 13 puces Apple, Windows 10 22H2+ x64, Ubuntu 22.04+ x64.
  - Données : macOS `~/Library/Application Support/Octogit/`, Windows `%APPDATA%\Octogit\`, Linux `~/.local/share/Octogit/`, obtenus par l'API de chemins de Tauri depuis `platform` ; `OCTOGIT_DATA_DIR` l'emporte sur les trois. Le nom de dossier reste `Octogit` (pas l'identifiant du bundle) : les données macOS existantes doivent être retrouvées, aucune migration.
  - Trousseau : crate `keyring` : trousseau macOS, Gestionnaire d'identification de Windows, Secret Service sous Linux ; un seul service « Octogit SSH passphrase », une entrée par chemin de clé.
  - OpenSSH : macOS `/usr/bin/ssh` et `/usr/bin/ssh-keygen` ; Windows `C:\Windows\System32\OpenSSH\ssh.exe` et `ssh-keygen.exe`, jamais l'`ssh` de Git for Windows ; Ubuntu `ssh` et `ssh-keygen` du `PATH` (paquet `openssh-client`) ; client absent : erreur lisible au premier usage, aucun prérequis vérifié au lancement. Clé imposée par `core.sshCommand` = `ssh -i <clé> -o IdentitiesOnly=yes -o IdentityAgent=none` ; test d'authentification `ssh -T git@github.com` interrompu à 10 s.
  - Git : contrôle à chaque lancement par `git --version` ; `xcode-select` et le shim d'Apple seulement sous macOS.
  - Plugins `dialog`, `clipboard-manager`, `opener` et menu d'édition natif (API Menu de Tauri) : tels quels sur les trois systèmes.
- `crates/platform/src/lib.rs` (un seul fichier) : plugins, `git_available` / `git_available_in` (shim Apple `/usr/bin`, `xcode-select -p`), `open_command_line_tools_install`, `openable_path`, `open_in_default_app`, `pick_folder`, `pick_file`, `write_clipboard`, `popup_edit_menu` (déjà multi-plateforme), `PassphraseStore`, `KeychainStore` (`kind` « macos-keychain »), `MemoryPassphraseStore`. `is_executable_file` utilise `std::os::unix` : à porter (cfg). Les tests utilisent des faux binaires `sh` et `std::os::unix::fs::symlink` : les garder sous `#[cfg(unix)]`.
- `crates/platform/Cargo.toml` : `keyring = { version = "3", features = ["apple-native"] }` : une dépendance par système (`[target.'cfg(…)'.dependencies]` : `apple-native`, `windows-native`, `sync-secret-service` ou équivalent de keyring 3).
- `src-tauri/src/lib.rs` : `data_dir()` (chemin macOS écrit en dur depuis `HOME`), `home_dir()` et `ssh_dir()` (lisent `HOME` ; Windows : `USERPROFILE`, dossier `.ssh` du profil), `passphrase_store()` (toujours `KeychainStore`). Ces trois fonctions passent par `platform`.
- `src-tauri/src/commands.rs` : `install_command_line_tools` et `copy_install_command` appellent `open_command_line_tools_install` (macOS seulement, voir hors périmètre) ; `open_edit_menu` appelle `popup_edit_menu`.
- `src-tauri/src/launch.rs` : appelle `octogit_platform::git_available()`.
- `crates/identity/src/ssh.rs` : constantes `SSH_KEYGEN` et `SSH` en chemins macOS, `std::os::unix::fs::{DirBuilderExt, OpenOptionsExt}` (droits 0600/0700), askpass en script et tube nommé. La résolution des deux binaires doit venir du système (par `platform` ou une fonction injectée, `identity` ne dépendant pas de Tauri) ; sous Windows, droits Unix et tube nommé de l'askpass à remplacer par l'équivalent Windows ; la passphrase ne passe jamais par la ligne de commande ni un fichier d'Octogit. Autres usages de `/usr/bin/ssh-keygen` : tests de `crates/git/tests/*.rs` et `src-tauri/examples/octogit-bridge.rs` (laisser sur macOS, `#[cfg(unix)]` si besoin de compiler ailleurs).
- `src-tauri/examples/octogit-bridge.rs` : `FileKeychain` implémente `PassphraseStore` ; garder compilable après tout changement du trait.
- `src-tauri/Cargo.toml` : dépend de `octogit-platform`.
- Rust : après toute modification de signature, lancer une fois `cargo test --workspace --no-run` et corriger tous les sites signalés avant les tests.
- Fiches des stories dont S-108 dépend : aucune. Points « reporter vers S-108 » dans les fiches existantes : aucun.

## Worktree
(ajouté par `/story` si lot en parallèle)

## Tests à écrire d'abord
- [ ] distribuer-et-mettre-a-jour CA-3 (données) → test Rust : résolution du dossier de données par système sur des entrées injectées (macOS, Windows, Linux) ; `OCTOGIT_DATA_DIR` l'emporte ; le nom de dossier final est `Octogit`
- [ ] distribuer-et-mettre-a-jour CA-3 (clés SSH) → tests Rust de la résolution des binaires : Windows `System32\OpenSSH\ssh.exe` et `ssh-keygen.exe` (jamais un `ssh` du `PATH`, même celui de Git for Windows), Ubuntu et macOS comme décrit ci-dessus ; client absent = erreur lisible nommant l'outil, au premier usage seulement (rien au lancement)
- [ ] distribuer-et-mettre-a-jour CA-3 (Git) → test Rust : hors macOS, `git_available_in` ne cherche ni ne lance `xcode-select` et lance seulement `git --version` ; comportement macOS inchangé (tests existants verts)
- [ ] distribuer-et-mettre-a-jour CA-3 (trousseau) → test Rust : le `PassphraseStore` de production a un `kind` propre à chaque système, choisi à la compilation (« macos-keychain » inchangé sur macOS) ; `MemoryPassphraseStore` inchangé
- [ ] distribuer-et-mettre-a-jour CA-3 (profils, isolation) → test Rust : `home_dir` et `ssh_dir` par système (Windows : `USERPROFILE`) ; `OCTOGIT_SSH_DIR` l'emporte
- [ ] distribuer-et-mettre-a-jour CA-3 (non-régression macOS) → `pnpm test` et les e2e liés (`pnpm e2e e2e/git-absent.spec.ts` et les specs de profils et de clés SSH touchées par le diff) restent verts

## Hors périmètre
- Raccourcis Ctrl et polices : S-109. État « Git not found » propre à Windows et Linux, ouverture de la page de Git, revérification et lecture du `PATH` dans le registre : S-110 (ici, seulement le contrôle `git --version` sans `xcode-select` hors macOS ; l'installation par `xcode-select` reste macOS).
- Workflow de release, installateurs, icônes : S-111. `AboutDialog`, crate `update`, `DataTooNew` : S-112 à S-116.
- Aucun écran, aucun texte d'interface ni contrat de commande nouveau ; aucune nouvelle dépendance ; pas de migration des données.
- E2e sous Windows et Ubuntu : non (`stack.md`) ; ne pas modifier les e2e pour les y faire tourner.

## Documentation à mettre à jour
- README : « Prérequis » (client OpenSSH par système : Windows, client OpenSSH de Microsoft ; Ubuntu, paquet `openssh-client`) ; « Profils » (passphrases : trousseau macOS, Gestionnaire d'identification de Windows, Secret Service sous Linux, test manuel sur chaque système) ; « Données » (emplacement par système) ; « Organisation du repo » (`crates/platform` : intégrations propres à chaque système).
- `.env.example` : ligne « Dans l'application livrée : ~/Library/Application Support/Octogit/ » → emplacement par système ; `OCTOGIT_SSH_DIR` : défaut `~/.ssh` du profil utilisateur sous Windows.
- Rattrapage : README et `.env.example` ne parlent que de macOS 13 alors que `stack.md` du 19/12/2026 couvre trois systèmes ; mettre à jour la phrase d'introduction et les prérequis de plateforme (Windows 10 22H2+ x64, Ubuntu 22.04+ x64), sans écrire les parties livraison, premier lancement et release (S-111).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par `pnpm e2e <fichier>`
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Vérification manuelle, par l'humain ou un collègue, sous Windows x64 et Ubuntu x64 (hors `pnpm`, `stack.md`) : `pnpm tauri dev` ou un build ; création de deux profils avec chacun sa clé SSH ; dépôt rattaché à chaque profil et vérification du `.git/config` local (identité, `core.sshCommand`) ; blocage d'une identité non conforme ; passphrase enregistrée dans le trousseau du système et non redemandée après relance ; données écrites dans l'emplacement du système ; menu d'édition natif (Cut, Copy, Paste, Select All) dans un champ de saisie. Résultat noté dans le journal : hypothèse risquée du 18/12/2026 (isolation de deux comptes) validée ou infirmée
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `a1a8949`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé après reprise : `pnpm format:check` échouait sur `adr/0001-…md` (préexistant), formaté d'office par story-runner (pas par l'humain) ; tests, lint, build, e2e liés verts | |
| 1 | reviewer (opus) | 4 bloquants (test Windows sans mutation probante, askpass Windows refusé, données hors API Tauri, prérequis README), 6 mineurs | à corriger (`stories/S-108-revue-1.md`) |
| 2 | dev | bloqué sur une question (askpass Windows) ; bloquants 1, 3, 4 et mineurs 5, 6, 7, 8, 10 corrigés, qualité verte (instable connu `detection_writes_nothing_in_a_repository` relancé vert) ; reviewer non lancé | |
| 2 (reprise) | dev | askpass Windows porté (tube nommé, `windows-sys` 0.61, DACL), refus retiré, README ; qualité verte, e2e liés verts (50) ; code Windows non compilé ici (cible absente) | |
| 3 | dev | import `OpenProcessToken` corrigé, imports `windows_sys` revérifiés par lecture, README ; qualité verte (instable `working_tree.rs:284` relancé vert), e2e liés verts | |
| 3 | reviewer | aucun problème (module `win_pipe` jugé par lecture, non compilé : cible Windows absente) | validé (`stories/S-108-revue-3.md`) |
| fin | run de fin | `pnpm e2e` : 828/829, `panel.spec.ts` CA-10 (1280x720) échoué puis vert seul (7/7), fichier hors diff, instable préexistant. `pnpm audit:deps` (Cargo.lock changé) : 3 avis `serde_json` 1.0.154 (préexistants, hors diff) + avertissements « unmaintained » de `zbus`/`zvariant` via `keyring` | à décider |
| 2 | reviewer (opus) | 1 bloquant (`OpenProcessToken` importé du mauvais module `windows-sys`, `identity` ne compile pas sous Windows), 1 mineur README | à corriger (`stories/S-108-revue-2.md`) |

## Décisions de l'humain

### Question en attente (passage 2) : askpass Windows (bloquant 2 de la revue 1)
Porter le tube nommé exige `windows-sys` (dépendance, `Cargo.lock`, audit). Options :
- a) autoriser `windows-sys` dans `crates/identity` pour le tube nommé (+ vérification manuelle sous Windows) ;
- b) garder le refus actuel (Test connection échoue sous Windows pour une clé à passphrase) et l'accepter comme limite de CA-3 ;
- c) déplacer l'askpass dans `platform` (déjà dépendant de Tauri), fonction injectée à `identity` ; `Cargo.lock` peut changer quand même.
Option proposée par dev : a. Réponse : a) autoriser `windows-sys` dans `crates/identity` pour le tube nommé de l'askpass Windows (décision de l'humain, S-108.1, 20/12/2026). Vérification manuelle sous Windows à ajouter aux notes. S-108.2 : a) `core.sshCommand` laissé sans chemin absolu, à vérifier au test manuel Windows (décision de l'humain, 20/12/2026).

### Après la revue 1
- Mineurs 5, 6, 7, 8, 10 : traiter (d'office), passage 2.
- Mineur 9 (ADR reformaté) : traiter (d'office) : conserver le formatage requis par `format:check`, le signaler dans le message de commit.
- « À décider » `core.sshCommand` sans chemin absolu sous Windows : va dans « À décider » de la réponse, la story continue sans lui (touche le contrat de conformité des `.git/config`, ressort de l'humain).
### Après la revue 2
- Mineur 2 (README, puce collée) : traiter (d'office), passage 3.
- « À décider » : installer les cibles Rust `x86_64-pc-windows-msvc` et `x86_64-unknown-linux-gnu` sur le poste (configuration de l'environnement de l'humain) : va dans « À décider » de la réponse, la story continue sans lui.
- Pour information : passphrase non ASCII (`café`) entre `ssh-keygen` (`echo` dans un `.cmd`, page de code console) et le tube (UTF-8) : pris en compte (pour information), à vérifier au test manuel Windows.
- Vérification manuelle Windows à ajouter (askpass tube nommé) : Test connection sur clé à passphrase enregistrée (OpenSSH 8.1, `SSH_ASKPASS_REQUIRE` absent) affiche « authenticated as @… » ; aucune fenêtre console visible ; `%TEMP%` avec espace et utilisateur à accents ; tube `\\.\pipe\octogit-askpass-*` refusé à un autre compte puis disparu, dossier `%TEMP%\octogit-ssh-pipe-*` disparu ; `core.sshCommand` sans chemin absolu exécuté correctement par Git.

### Bilan du lot (valeur 28)
- S-108.3 : a) installer les cibles Rust `x86_64-pc-windows-msvc` et `x86_64-unknown-linux-gnu`, puis `cargo check -p octogit-identity --target x86_64-pc-windows-msvc` avant le test manuel Windows (décision de l'humain, 20/12/2026).
- S-108.4 : a) monter `serde_json` (correctif à partir de 1.0.157, RUSTSEC-2026-0650, -0649, -0659) dans un commit ou une story à part (décision de l'humain, 20/12/2026).

### Après la revue 1 (suite, pour information)
- Pour information : OpenSSH 8.1 sur Windows 10 22H2 (`SSH_ASKPASS_REQUIRE` absent), fenêtres console, espace dans `%TEMP%` : pris en compte, à vérifier au test manuel Windows.
