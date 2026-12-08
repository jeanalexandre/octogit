# Revue S-103 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:rs -p octogit-app --test network_robustness` | ✅ 13/13 |
| `pnpm test:js src/lib/fetchScheduler.test.ts src/App.busy.test.ts` | ✅ 52/52 |
| Relecture du diff depuis e44552a (`commands.rs`, `bindings.ts`, `network_robustness.rs`, `App.svelte`, `toasts.svelte.ts`, tests) | aucune régression |

Je n'ai pas relancé l'e2e (`dev` : verts, 57). Je n'ai pas refait de captures : le passage ne touche pas le rendu.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| synchroniser CA-20 | couvert | inchangé depuis le passage 1 : `network_robustness.rs`, `App.busy.test.ts`, `git-errors.spec.ts` |
| explorer-l-historique CA-5 | couvert | inchangé |
| explorer-l-historique CA-45 | couvert | inchangé, plus le test de remplacement de `e2e/offline.spec.ts` |
| explorer-l-historique CA-47 | couvert | `fetchScheduler.test.ts`, `App.busy.test.ts` (3 cas de remplacement) |

## Suivi des mineurs du passage 1
| # | Statut | Preuve |
|---|---|---|
| 1 | levé | Les commentaires de `pull_repository`, `push_tag_repository`, `push_repository` et `force_push_repository` décrivent maintenant `FetchFailureView` (`kind` `offline` / `failed`). `src/lib/bindings.ts` est régénéré avec le même texte. |
| 2 | levé | `network_robustness.rs` : `FakeSsh` garde le verrou et son `Drop` rétablit `PATH`, `FAKE_SSH_MODE` et `FAKE_SSH_LOG`. Les 13 tests passent. |
| 3 | levé | `App.svelte:466-478` : `emit` rend l'id et `fetchToastId` reste `null` si l'id existait déjà (fusion avec un Toast de Fetch All). `App.busy.test.ts` a un test dédié. Pas de contre-épreuve sur ce test, mais il exerce le cas exact relevé au passage 1. |

## Interface
Aucun changement de rendu depuis le passage 1 : captures conformes, pas de nouvel écart.

## Problèmes
Aucun.

## Pour l'humain
- **pour information** : les deux points du passage 1 restent valables et inchangés : le Pull hors réseau sur une branche divergée rend un Toast hors ligne, et Force push / Push tag ne montrent pas le `kind` dans l'interface.
