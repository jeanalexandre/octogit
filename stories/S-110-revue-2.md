**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:rs -p octogit-platform demarrer_un_depot_ca_29` | ✅ 6 passés (dont les 3 tests du relais) |
| Lecture du diff depuis `4b4015c` : `crates/platform/src/lib.rs`, `src-tauri/src` (`commands.rs`, `launch.rs`, `lib.rs`), `octogit-bridge.rs` | Le seul changement du passage 2 est le relais dans `git_available()`. |
| `git grep` des appels `Command::new("git")` (crates `git`, `identity`, `src-tauri`) et de `.env("PATH")` | Aucun appel de `git` ne fixe son propre `PATH`, et `.env("PATH")` n'apparaît que dans `platform`. |

Je n'ai relancé ni les tests JS ni les e2e. Le passage 2 ne touche ni l'interface ni les tests JS.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| CA-29 (reprise sans relance ; décision S-110.2 : `PATH` relayé à tous les lancements de `git` sous Windows) | couvert | `relayed_path_for` et `git_search_path_for` sont testés (l. 1134-1184 et 1188). Le câblage `git_available()` vers `set_var` n'est pas exécuté en test, faute de Windows, mais je l'ai lu : il est correct. |
| CA-27, 28, 30, 31 et non-régression macOS | inchangés depuis la revue 1 | Le diff du passage 2 ne les touche pas. |

Test `demarrer_un_depot_ca_29_nothing_is_relayed_outside_windows_or_without_a_registry_path` : **il prouve son critère**, même s'il passe déjà avec le squelette (il n'a pas de rouge constaté).
- Il vérifie quatre cas où `None` est attendu : Linux, macOS, registre illisible, `PATH` identique.
- Une implémentation qui relaierait sur un autre système, ou sans registre, ferait échouer l'assertion correspondante.
- Un `set_var` hors Windows reste donc impossible, et c'est le point de sécurité qui compte. Le test n'est pas bloquant.
- Le test positif voisin (`windows_relays_the_registry_path…`) donne l'ordre attendu : dossiers du registre, puis ceux du processus qui manquent, sans doublon. Il serait rouge avec le squelette.

## Évaluation du relais par `set_var`
- **Correction** : `git_available()` est appelé par `launch_state` à chaque lancement et à chaque revérification, donc le `PATH` du processus est relayé dès le démarrage, puis à chaque tour de minuterie. Le relais est idempotent. Si le registre est illisible, ou si `join_paths` échoue, le `PATH` n'est pas touché. La recherche de `git` reste faite sur le `PATH` du registre, comme avant.
- **Sécurité de `set_var` en multithread** : édition 2021, `set_var` est une fonction sûre. Elle ne s'exécute que si `os == Os::Windows` (`relayed_path_for` rend `None` ailleurs), donc le risque `getenv` concurrent sous Unix n'existe pas. Sous Windows, `SetEnvironmentVariableW` est thread-safe. Deux revérifications concurrentes calculent la même valeur : pas de défaut.
- **Bénéfice aux lancements de `git`** : les crates `git` et `identity/local.rs` font `Command::new("git")` sans fixer `PATH` : ils héritent du `PATH` du processus et trouvent le Git installé après le démarrage. La décision S-110.2 est tenue. Les `ssh-keygen`, `ssh-agent` et `ssh-add` ont des chemins absolus Unix, hors sujet.

## Interface
Sans objet pour ce passage : aucun fichier d'interface n'a changé depuis la revue 1, où les 12 captures étaient conformes.

## Problèmes
Aucun bloquant ni mineur.

## Pour l'humain
- **pour information** : sous Windows, le `PATH` du processus est désormais réordonné dès le lancement, registre d'abord, y compris quand Git est déjà installé. Si l'utilisateur avait mis un dossier en tête du `PATH` de son terminal avant de lancer Octogit, un `git` du registre peut passer devant celui-là. Cet ordre est la conséquence directe de la décision S-110.2 et n'a pas d'effet sur macOS ni sur Linux.
- **pour information** : le relais sous Windows et le message réel de `opener` ne se voient que lors du test manuel Windows de la fiche. Aucun test automatique ne l'exerce.
