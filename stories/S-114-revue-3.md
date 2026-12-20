# Revue S-114 : passage 3

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 3 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/update-banner.spec.ts` | ✅ 12 tests, stables |
| Lecture de `e2e/update-banner.spec.ts:160-237` et de `src-tauri/examples/octogit-bridge.rs:461-545` | ✅ les deux nouveaux tests peuvent échouer si la garde est retirée |
| `git status` après la revue | inchangé. `pgrep` indisponible dans le sandbox (`sysmond service not found`) : processus restants non vérifiés. Le serveur web est lancé et arrêté par Playwright. |

## Critères d'acceptation
Inchangés depuis le passage 2 : tous couverts. La seule modification de ce passage est le test de la garde du pont.

## Interface
Pas de changement d'interface depuis le passage 2, conforme alors. Pas de nouvelles captures.

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | `e2e/update-banner.spec.ts:164-237` : `withProxyWitness` retire `OCTOGIT_RELEASES_URL` et pointe `HTTPS_PROXY`, `HTTP_PROXY` et `ALL_PROXY` vers un serveur TCP témoin qui compte les connexions. Le test lance le vrai binaire `octogit-bridge` : `check_update` rend `null`, `watch_updates` n'émet que `{"ready":true}` malgré une minuterie à 100 ms, `connections` reste vide. Sans la garde `releases_url_set()` (`octogit-bridge.rs:461`), le témoin compte une connexion ; `dev` a constaté ce rouge (`Received: ["connexion"]`). |

## Problèmes
Aucun.

## Pour l'humain
RAS
