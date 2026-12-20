# Revue S-108 : passage 3

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 3 |
| Lecture de `crates/identity/src/ssh.rs:269-412` (`win_pipe`) contre `windows-sys` 0.61.2 (sources extraites du cache cargo, dans le scratchpad) | ✅ les 14 imports sont au bon module. `OpenProcessToken` et `GetCurrentProcess` viennent maintenant de `Win32::System::Threading` (`ssh.rs:289`) |
| Signatures et types, appel par appel | ✅ `OpenProcessToken`, `GetTokenInformation`, `ConvertSidToStringSidW`, `ConvertStringSecurityDescriptorToSecurityDescriptorW`, `CreateNamedPipeW`, `ConnectNamedPipe`, `WriteFile`, `LocalFree`, `GetLastError` concordent ; `BOOL = i32`, `SECURITY_ATTRIBUTES` à trois champs, `TOKEN_USER.User.Sid` est un `PSID` |
| Constantes | ✅ `TOKEN_QUERY`, `TokenUser`, `SDDL_REVISION_1`, `PIPE_ACCESS_OUTBOUND`, `FILE_FLAG_FIRST_PIPE_INSTANCE`, `PIPE_TYPE_BYTE`, `PIPE_WAIT`, `PIPE_REJECT_REMOTE_CLIENTS`, `INVALID_HANDLE_VALUE` |
| Fonctionnalités de `crates/identity/Cargo.toml` | ✅ `Win32_Foundation`, `Win32_Security`, `Win32_Security_Authorization`, `Win32_Storage_FileSystem`, `Win32_System_IO`, `Win32_System_Pipes`, `Win32_System_Threading` suffisent |
| Lecture du reste du code `cfg(windows)` (`PipedAskPass::new`, `Pipe::serve`, `Drop`) | ✅ pas d'erreur de types ni d'emprunt |
| `git status` avant et après la revue | inchangé |

Limite : le module n'a pas pu être compilé sur ce poste (seule la cible `aarch64-apple-darwin` est installée). La preuve est par lecture, pas par `cargo check --target`.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| CA-3 (données, profils, binaire SSH, macOS, Linux, Git, trousseau, non-régression macOS) | couvert | inchangé depuis le passage 2 |
| CA-3 (clés SSH : passphrase de Test connection sous Windows) | couvert, à confirmer par un build Windows | `crates/identity/src/ssh.rs:268-455` ; tests `the_windows_pipe_name_is_unique_and_made_of_safe_characters`, `the_windows_pipe_script_only_reads_the_named_pipe` |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (bloquant : import `OpenProcessToken`) | levé | `ssh.rs:279-281` et `ssh.rs:289` |
| 2 (mineur : puce README collée) | levé | `README.md:143` et `:144` |

## Problèmes
Aucun.

## Pour l'humain
- **à décider** : la seule cible Rust installée est `aarch64-apple-darwin`. Ajouter `x86_64-pc-windows-msvc` et `x86_64-unknown-linux-gnu` permettrait un `cargo check --target …` pendant S-108 à S-111. Sans elles, le premier vrai build Windows reste le test de ce module.
- **pour information** : à vérifier pendant le test manuel Windows, avec une passphrase non ASCII (par exemple `café`) : `ssh-keygen` la reçoit par `echo` dans un script `cmd` (page de code console), Test connection l'envoie en UTF-8 par le tube.
