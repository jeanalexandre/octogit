**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-96 test:js src/lib/components/CommitGraph.test.ts src/lib/screens/History.test.ts` | ✅ 147 tests passés |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-96 e2e e2e/deselect.spec.ts` | ✅ 7 passés |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-48 (clic simple isolé, resélection, double-clic, Entrée) | couvert | `CommitGraph.test.ts` et `History.test.ts` avec la fenêtre à 500 ms : rien à 400 ms, `ondeselect` une seule fois à 600 ms, annulation par le second clic ou `dblclick`. `deselect.spec.ts` passe. |
| CA-49 | couvert | `History.test.ts` et `deselect.spec.ts`. |
| organiser-l-espace CA-22 | couvert | `deselect.spec.ts`, aux trois tailles. |

## Suivi
Le mineur du passage 1 est levé. Dans `CommitGraph.svelte:408`, `DOUBLE_CLICK = 500`. Le diff depuis la référence ne touche que le périmètre de la fiche.

## Interface
Pas de captures : le passage 2 ne change que la valeur de la fenêtre de double-clic, sans CSS ni balisage.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `README.md:49` | La doc dit « fenêtre de double-clic écoulée (350 ms) » alors que le code attend 500 ms. | Remplacer 350 par 500. |

## Pour l'humain
RAS
