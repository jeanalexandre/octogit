# Revue S-108 : passage 2

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-platform` (deux fois) | ✅ 18/18, stable |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-identity ssh` | ✅ 15 + 1 + 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-app keychain` | ✅ 5/5 |
| `OCTOGIT_PORT=1497 pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/git-absent.spec.ts e2e/profiles.spec.ts e2e/connection.spec.ts` | ✅ 32/32. Lancé hors sandbox à cause du refus `MachPortRendezvousServer`. Le port est libre après le passage |
| Mutation sur une copie hors dépôt : sous Windows, `openssh_tool_in` renvoie l'`ssh` du `PATH` avant `System32\OpenSSH`. Puis `test:rs -p octogit-platform windows_uses` | ❌ comme attendu : `lib.rs:590` échoue (`left: Ok(".../windows-path/ssh")`), donc le test détecte le mutant. La copie partageait le `target` du dépôt (ignoré par Git). Les artefacts de `octogit-platform` ont été nettoyés par `cargo clean -p`, puis les tests relancés sur le vrai code : verts |
| Lecture de l'API `windows-sys` 0.61.2, extraite du cache cargo dans le scratchpad, pour chaque import de `win_pipe` | ❌ `OpenProcessToken` n'existe pas dans `Win32::Security` (problème 1) |
| `rustup target list --installed` | seule la cible `aarch64-apple-darwin` est installée : le code `cfg(windows)` n'a jamais été compilé |
| `git status` avant et après la revue | inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-3 (données) | couvert | `..._the_data_folder_is_octogit_in_the_data_place_of_tauri` (passe par `tauri::test::mock_app`, et sous macOS le chemin finit par `Library/Application Support/Octogit`) ; `..._octogit_data_dir_wins_over_the_folder_of_the_system` ; `init_data_dir` est appelé dans `setup` (`src-tauri/src/lib.rs:194`) |
| CA-3 (profils, isolation : `home_dir`, `ssh_dir`) | couvert | `..._the_home_is_userprofile_on_windows_and_home_elsewhere`, `..._a_missing_or_empty_home_is_unknown_never_a_relative_path`, `..._the_ssh_folder_is_dot_ssh_of_the_profile_unless_overridden` |
| CA-3 (clés SSH : binaire Windows) | couvert | `..._windows_uses_the_openssh_of_system32_never_the_path` : un vrai `PATH` contenant un `ssh` ; le mutant est détecté |
| CA-3 (clés SSH : macOS, Linux, client absent) | couvert | `..._macos_uses_usr_bin_and_a_missing_client_names_the_tool` (message exact) et `..._linux_takes_ssh_from_the_path_and_a_missing_client_is_a_readable_error`. L'outil est résolu au premier usage : `src-tauri/src/ssh_keys.rs:30`, `src-tauri/src/commands.rs:1477` |
| CA-3 (clés SSH : passphrase de Test connection sous Windows) | **partiel** | le portage existe (`crates/identity/src/ssh.rs:268-456`), mais il ne compile pas sous Windows (problème 1). Les parties testables sur macOS sont couvertes : `the_windows_pipe_name_is_unique_and_made_of_safe_characters`, `the_windows_pipe_script_only_reads_the_named_pipe` |
| CA-3 (Git) | couvert | `..._outside_macos_git_is_checked_by_git_version_only` ; les tests macOS existants sont verts |
| CA-3 (trousseau) | couvert | `..._each_system_has_its_own_keychain_kind`, `the_application_always_uses_the_keychain_of_its_system` |
| CA-3 (non-régression macOS) | couvert | les e2e `git-absent`, `profiles` et `connection` sont verts (32/32) |

Le tube Windows a été relu (DACL, première instance, lecture unique), sans pouvoir le compiler. La conception tient :
- **DACL protégée** `D:P(A;;GA;;;<SID courant>)` : aucun autre compte n'a accès.
- **`FILE_FLAG_FIRST_PIPE_INSTANCE`** avec une seule instance : un tube créé à l'avance sous le même nom fait échouer la création, sans fuite.
- **`PIPE_REJECT_REMOTE_CLIENTS`** : aucun client distant.
- **Handle non hérité** (`bInheritHandle: 0`) : `ssh` ne le reçoit pas.
- **Lecture unique** : une connexion, une écriture, `FlushFileBuffers`, `DisconnectNamedPipe`, puis fermeture du handle.
- **Passphrase** : elle ne passe que par le tube. Le script `.cmd` ne contient que le nom du tube, et `SSH_ASKPASS` ne porte que le chemin du script.
- **`Drop`** : si `ssh` n'a jamais lu le tube, la passphrase n'est écrite que vers un client ouvert par Octogit lui-même.

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | Le `PATH` du test est réel (`path_with_a_fake_ssh`, `crates/platform/src/lib.rs:563-577`) et contient bien un `ssh` (`lib.rs:582-585`). Le mutant « `PATH` d'abord » fait échouer `lib.rs:590` (contre-épreuve ci-dessus) |
| 2 | **maintenu** | `PipedAskPass` est porté sous Windows (tube nommé, DACL, première instance), avec `windows-sys` comme l'a autorisé l'humain. La phrase « pas encore transmise » a disparu du README. Mais le module `win_pipe` ne compile pas sous Windows (problème 1) : sous Windows, Test connection ne fonctionne toujours pas, et le crate `identity` ne se construit même pas |
| 3 | levé | `system_data_dir` passe par `app.path().data_dir()` (`crates/platform/src/lib.rs:65-70`) et `init_data_dir` est appelé dans `setup`. `OCTOGIT_DATA_DIR` reste prioritaire et le nom `Octogit` est gardé. Tests verts |
| 4 | levé | README, « Prérequis » : paquets Tauri d'Ubuntu, plus `libdbus-1-dev` et `pkg-config` ; outils de build MSVC et WebView2 pour Windows ; lien vers les prérequis officiels |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | crates/identity/src/ssh.rs:279-282 | `use windows_sys::Win32::Security::{GetTokenInformation, OpenProcessToken, …}` : dans `windows-sys` 0.61.2, `OpenProcessToken` est déclaré dans `Win32::System::Threading` (`src/Windows/Win32/System/Threading/mod.rs:244`) et nulle part dans `Win32::Security` (aucune occurrence dans `Security/mod.rs`). Sous Windows, l'import échoue (E0432) : `octogit-identity`, donc toute l'application, ne compile pas. L'objectif de la fiche (« fonctionnent sur les trois ») et le bloquant 2 restent non tenus. Les 13 autres imports ont été vérifiés un par un et sont au bon module | Importer `OpenProcessToken` depuis `windows_sys::Win32::System::Threading`, avec `GetCurrentProcess` (fonctionnalités `Win32_System_Threading` et `Win32_Security`, déjà présentes). Si l'humain installe la cible (voir « Pour l'humain »), `cargo check -p octogit-identity --target x86_64-pc-windows-msvc` doit passer avant de rendre la story |
| 2 | mineur | README.md:143 | La puce « **Test connection** » est collée à la fin de la puce « **Passphrases** » (`… son dossier .ssh.- **Test connection** …`). Dans le rendu, les deux forment un seul paragraphe | Revenir à la ligne avant `- **Test connection**` |

## Pour l'humain
- **à décider** : la seule cible Rust installée sur ce poste est `aarch64-apple-darwin`. Le code réservé à Windows (tube nommé de l'askpass) n'a donc jamais été compilé, et une erreur d'import l'empêche de se construire sous Windows. Ajouter les cibles `x86_64-pc-windows-msvc` et `x86_64-unknown-linux-gnu` permettrait un `cargo check --target …` par crate pendant les stories de portage (S-108 à S-111). Sans cela, ces erreurs n'apparaîtront qu'au premier build sous Windows ou dans le workflow de release.
- **pour information** : à vérifier pendant le test manuel Windows, avec une passphrase non ASCII (par exemple `café`). `ssh-keygen` la reçoit par `echo` dans un script `cmd`, qui écrit peut-être dans la page de code de la console. Test connection, lui, l'envoie en UTF-8 par le tube. Si les octets diffèrent, Test connection échoue pour une clé générée par Octogit. Elle risque aussi de ne plus s'ouvrir avec la passphrase tapée dans un autre outil.
