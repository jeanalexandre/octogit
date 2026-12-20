# Revue S-108 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-platform` (deux fois) | ✅ 17/17, stable |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-identity ssh` | ✅ |
| `OCTOGIT_PORT=1497 pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/git-absent.spec.ts e2e/profiles.spec.ts e2e/connection.spec.ts` | ✅ 32/32. Le port 1420 était déjà pris par un autre processus. Lancé hors sandbox à cause du refus `MachPortRendezvousServer` |
| Mutation hors dépôt (copie dans le scratchpad) : le `PATH` passe avant `System32\OpenSSH` sous Windows dans `openssh_tool_in`, puis `test:rs -p octogit-platform windows_uses` | attendu rouge, mais le test reste **vert** : il ne détecte pas le mutant (problème 1) |
| `git status` avant et après la revue | inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-3 (données) | couvert, mais la mise en œuvre est contraire à `stack.md` (problème 3) | `..._the_data_folder_is_named_octogit_in_the_place_of_each_system` et `..._octogit_data_dir_wins_on_every_system` : les chemins attendus sont concrets, un écart ferait échouer le test |
| CA-3 (profils, isolation : `home_dir`, `ssh_dir`) | couvert | `..._the_home_is_userprofile_on_windows_and_home_elsewhere`, `..._the_ssh_folder_is_dot_ssh_of_the_profile_unless_overridden` |
| CA-3 (clés SSH : binaire Windows) | **partiel** | `..._windows_uses_the_openssh_of_system32_never_the_path` ne prouve pas « jamais le `PATH` » (mutation survivante, problème 1) |
| CA-3 (clés SSH : macOS, Linux, client absent) | couvert | `..._macos_uses_usr_bin_and_a_missing_client_names_the_tool` (assertion d'erreur faible, problème 7) et `..._linux_takes_ssh_from_the_path_and_a_missing_client_is_a_readable_error`. Résolution seulement au premier usage : `src-tauri/src/ssh_keys.rs:30`, `src-tauri/src/commands.rs:1476` |
| CA-3 (clés SSH : passphrase de Test connection sous Windows) | **absent** | `crates/identity/src/ssh.rs:259-264` refuse sous Windows (problème 2) |
| CA-3 (Git) | couvert | `..._outside_macos_git_is_checked_by_git_version_only` : le journal des appels vérifie que seul `git --version` est lancé hors macOS. Les tests macOS existants sont verts |
| CA-3 (trousseau) | couvert | `..._each_system_has_its_own_keychain_kind`, plus `src-tauri/src/lib.rs:210`, qui fixe `Os::current()` à macOS sur ce poste |
| CA-3 (non-régression macOS) | couvert | les e2e `git-absent`, `profiles` et `connection` sont verts |

Sur les tests dont le seul rouge était une erreur de compilation, le reviewer a relu chaque assertion et tenté une mutation. Huit sur neuf échoueraient si leur critère n'était pas tenu. Le neuvième, `windows_uses_the_openssh_of_system32_never_the_path`, ne prouve pas son critère.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | crates/platform/src/lib.rs:508-518 | Le `PATH` du test (`C:\Program Files\Git\usr\bin`) n'existe pas sur le poste de test. `find_in_path` n'y trouve donc rien, et un code qui préfère le `PATH` (`ssh` de Git for Windows) passe le test. Mutation constatée : le test reste vert. | Un `PATH` qui pointe vers un dossier temporaire réel contenant un faux exécutable `ssh` (le nom cherché par `find_in_path` sur l'hôte). Le test doit vérifier deux choses. Si `System32\OpenSSH\ssh.exe` existe, c'est ce chemin qui est rendu. S'il n'existe pas, le résultat est une erreur, même si le `PATH` contient un `ssh`. |
| 2 | bloquant | crates/identity/src/ssh.rs:259-264, README.md:57 | La fiche (Contexte technique, `ssh.rs`) demande de remplacer le tube nommé de l'askpass par l'équivalent Windows. `dev` a mis un refus à la place. Sous Windows, **Test connection** échoue pour toute clé protégée par une passphrase, alors que CA-3 exige que le parcours des profils passe sur chaque système. Le README présente cette limite comme acquise, sans décision de l'humain. | Porter `PipedAskPass` sous Windows. La passphrase passe par un canal lu une seule fois et réservé à l'utilisateur courant, jamais par l'environnement, un fichier ou la ligne de commande. Il faut aussi un test des parties testables sur macOS (script et nommage) et retirer la phrase « pas encore transmise » du README. Si c'est impossible sans dépendance nouvelle, le dire à l'humain au lieu de livrer le refus. |
| 3 | bloquant | crates/platform/src/lib.rs:65-74 | `stack.md` (« Emplacement des données ») impose des chemins « obtenus par l'API de chemins de Tauri depuis le crate `platform` ». Le diff lit `HOME` et `APPDATA` à la main. Écart concret : sous Linux, `XDG_DATA_HOME` est ignoré, alors que l'API de Tauri le suit. | Passer par l'API de chemins de Tauri (dossier `Data`, puis `Octogit`), en gardant `OCTOGIT_DATA_DIR` prioritaire et le nom `Octogit`. Sinon, faire modifier `stack.md` par l'humain. |
| 4 | bloquant | README.md:44-45 | Avec `sync-secret-service`, `keyring` dépend de `dbus-secret-service`, qui lie la bibliothèque système libdbus. Un collègue qui suit le README pour `pnpm tauri dev` sous Ubuntu voit le build échouer s'il manque `libdbus-1-dev` et `pkg-config`. Les prérequis système de Tauri sous Ubuntu et Windows manquent aussi (rattrapage demandé par la fiche). | Dans « Prérequis », ajouter pour Ubuntu `libdbus-1-dev`, `pkg-config` et les paquets système de Tauri. Pour Windows, ajouter les outils de build MSVC et WebView2, ou un lien vers les prérequis officiels de Tauri. |
| 5 | mineur | src-tauri/src/lib.rs:210-213 | `the_application_always_uses_the_macos_keychain` attend toujours « macos-keychain ». Il échouera sous Windows et Linux. | `#[cfg(target_os = "macos")]`, ou comparer à `keychain_kind(Os::current())` tout en gardant une assertion macOS. |
| 6 | mineur | crates/identity/src/ssh.rs:453 | `use std::os::unix::fs::PermissionsExt;` n'est pas sous `#[cfg(unix)]` : les tests du crate ne compilent pas sous Windows. | `#[cfg(unix)]` sur l'import et sur les tests qui en dépendent. |
| 7 | mineur | crates/platform/src/lib.rs:535 | `error.contains("ssh")` passe aussi avec un message qui nomme `ssh-keygen`. | Vérifier le message exact (`"ssh was not found at /usr/bin/ssh."`). |
| 8 | mineur | crates/platform/src/lib.rs:59-61 | Si `HOME`, `APPDATA` ou `USERPROFILE` est absent, le chemin devient relatif au dossier courant. | Rendre une erreur ou un repli explicite. Le problème 3 peut le régler. |
| 9 | mineur | adr/0001-workflow-de-release-par-story.md:7,11,15 | Lignes vides ajoutées après les titres, hors périmètre de la story (formatage). | Garder la correction seulement si `format:check` l'exige, et le signaler dans le commit. |
| 10 | mineur | crates/platform/src/lib.rs:300, 354-356 | Commentaires encore « macOS seulement ». | Les mettre à jour pour les trois systèmes. |

## Pour l'humain
- **à décider** : `core.sshCommand` reste `ssh -F none -i <clé> …`, avec un `ssh` sans chemin. Sous Windows, Git for Windows lance cette commande par son propre shell, qui trouve son `ssh` embarqué. Or `stack.md` dit de ne jamais utiliser l'`ssh` de Git for Windows. L'isolation des comptes tient quand même (`-i`, `IdentitiesOnly`, `IdentityAgent=none`). Mettre le chemin absolu de l'OpenSSH de Windows changerait la valeur comparée pour juger la conformité des `.git/config` locaux. C'est à trancher, ou à vérifier pendant le test manuel.
- **pour information** : à vérifier pendant le test manuel Windows. Windows 10 22H2 livre OpenSSH 8.1. `SSH_ASKPASS_REQUIRE=force` n'existe qu'à partir d'OpenSSH 8.4, et `ssh-keygen` n'a aucun délai : la génération ou le déverrouillage d'une clé avec passphrase pourrait attendre une saisie console sans fin. Autres points à observer : l'askpass `.cmd` dans un `%TEMP%` dont le chemin contient une espace, et une fenêtre console qui s'ouvre à chaque sous-processus (`git --version`, `ssh-keygen`), faute de `CREATE_NO_WINDOW`.
