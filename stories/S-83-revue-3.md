# Revue S-83 : passage 3

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 3 |
| `pnpm e2e e2e/branch-remote-delete.spec.ts -g "origin injoignable" --repeat-each=10` | ✅ 10/10 |
| `pnpm e2e e2e/branch-remote-delete.spec.ts e2e/git-errors.spec.ts --repeat-each=2` | ✅ 48/48 |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| gerer-les-branches CA-6 | couvert | `e2e/checkout.spec.ts` (4 gestes), inchangé |
| gerer-les-branches CA-13 | couvert | `RefContextMenuBranch.test.ts`, `e2e/branch-manage.spec.ts` |
| gerer-les-branches CA-20 | couvert | tests unitaires et `e2e/operation-guard.spec.ts` |
| gerer-les-branches CA-22 | couvert | `e2e/git-errors.spec.ts` (4 gestes) et `e2e/branch-remote-delete.spec.ts:158` : stable |
| gerer-les-branches CA-25 | couvert | assertions d'absence de Toast dans les e2e de branche |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 test « origin injoignable » instable | levé | `page.setViewportSize(sizes[0])` à `branch-remote-delete.spec.ts:161` ; `--repeat-each=10` sans échec |

## Problèmes
Aucun.

## Pour l'humain
- **pour information** : `RefContextMenu` ne se replie pas dans la fenêtre. Un menu ouvert près du bas d'une fenêtre de 720 px de haut peut avoir des entrées hors écran. Défaut préexistant, non traité. Déjà signalé au passage 2.
