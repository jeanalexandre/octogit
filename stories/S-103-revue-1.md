# Revue S-103 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:rs -p octogit-app --test network_robustness` (3 fois) | ✅ 13/13, stable |
| `pnpm test:rs -p octogit-git` | ✅ |
| `pnpm test:rs -p octogit-app --test git_failures --test dirty_guard --test operation_guard --test identity_block --test push_commits` | ✅ |
| `pnpm test:js src/lib/fetchScheduler.test.ts src/App.busy.test.ts` (3 fois) | ✅ 51/51 |
| `pnpm e2e e2e/offline.spec.ts e2e/git-errors.spec.ts` | ✅ 24/24, puis 6/6 |
| Contre-épreuves Rust, Vitest, e2e sur copie hors dépôt (offline forcé à false / true par geste, garde `!output_is_offline` retirée, `emitSyncFailure` toujours erreur, remplacement supprimé ou ignorant un Toast fermé) | ❌ attendus : le rouge est prouvé pour chaque geste |
| Captures Playwright jetables (22), serveur arrêté après la revue | ✅ aucun débordement |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| synchroniser CA-20 | couvert | `crates/git/src/failure.rs` (3 tests) ; `src-tauri/tests/network_robustness.rs` (5 tests `synchroniser_ca_20_*`, rouge prouvé par contre-épreuve) ; `src/App.busy.test.ts` ; `e2e/git-errors.spec.ts` |
| explorer-l-historique CA-5 | couvert | `e2e/offline.spec.ts` (3 tailles) ; `src/App.busy.test.ts` |
| explorer-l-historique CA-45 | couvert | `e2e/offline.spec.ts` (12 s, fermeture, CA-43 en erreur) |
| explorer-l-historique CA-47 | couvert | `src/lib/fetchScheduler.test.ts`, `src/App.busy.test.ts`, `e2e/offline.spec.ts` |

## Interface
Toutes les captures (fetch auto hors ligne et refusé, remplacement, Toast fermé, Pull, Push, pile mixte avec « Dismiss all », Kraken clair ; 1500×900, 1920×1080, 1280×720) : conformes à ux.md, aucun écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src-tauri/src/commands.rs:1062-1064`, `:1272-1273` (et commentaires de `push_repository_to`, `force_push_repository`, `push_tag_repository`) | Ces commentaires disent encore « L'erreur est un message d'une ligne », alors que l'erreur est `{ kind, message }`. Recopiés dans `src/lib/bindings.ts`. | Décrire l'erreur `FetchFailureView` (`kind` `offline` / `failed`), puis `pnpm gen:bindings`. |
| 2 | mineur | `src-tauri/tests/network_robustness.rs` (`fake_ssh`) | `PATH`, `FAKE_SSH_MODE` et `FAKE_SSH_LOG` changés pour tout le processus, jamais rétablis. Le verrou ne sérialise que deux tests : les autres héritent du faux `ssh`. | Rétablir les variables à la libération du verrou (garde qui restaure à sa destruction). |
| 3 | mineur | `src/App.svelte:466-472` | Si le `Toast` du fetch automatique a fusionné (« ×n ») avec un `Toast` de Fetch All au texte identique, `emit` rend l'identifiant partagé : un remplacement retire aussi le résultat du Fetch All manuel. | Ne retenir `fetchToastId` que pour un `Toast` créé par le fetch automatique, ou décrémenter le compteur au lieu de retirer. |

## Pour l'humain
- **pour information** : un Pull (fast-forward only) hors réseau sur une branche divergée rend maintenant un `Toast` hors ligne ; avant, il rendait le refus « Branch has diverged » avec les nombres de la dernière synchronisation. Choix décrit dans le README, tranché par aucune spec.
- **pour information** : Force push et Push tag rendent bien le `kind` `offline` / `failed` (décision du 08/12), mais l'interface n'en fait rien : l'échec reste un texte dans `ForcePushDialog` ou près du bouton, sans `Toast` hors ligne ni « Details ».
