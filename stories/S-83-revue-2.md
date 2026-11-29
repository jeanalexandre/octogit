# Revue S-83 : passage 2

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js` sur `CommitDetail`, `OperationBlocked`, `RefContextMenuBranch`, `RefContextMenuOperation`, `History` | ✅ 180 tests |
| `pnpm e2e` sur `checkout`, `git-errors`, `branch`, `branch-manage`, `operation-guard`, `branch-remote-delete` | ❌ 67/68 ; `branch-remote-delete.spec.ts:158` (CA-22, « origin injoignable ») expiré (30 s) |
| `pnpm e2e e2e/branch-remote-delete.spec.ts` (seul) | ✅ 12/12 |
| même fichier, `-g "origin injoignable" --repeat-each=6` | ❌ 3 échecs sur 6, timeout. Menu ouvert, focus sur Checkout, « Delete from origin » jamais cliqué. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| gerer-les-branches CA-6 | couvert | `e2e/checkout.spec.ts:308-376`, 4 gestes ; Toast sans « Details », bouton de fermeture, aucune ligne d'erreur ailleurs, encore là après 12 s, branche, index, statut, refs inchangés. |
| gerer-les-branches CA-13 | couvert | `RefContextMenuBranch.test.ts`, `e2e/branch-manage.spec.ts:185-200`. |
| gerer-les-branches CA-20 | couvert | tests unitaires et `e2e/operation-guard.spec.ts`. |
| gerer-les-branches CA-22 | partiel | Checkout, création, Rename, « Delete local » testés et verts. Le test « Delete from origin » est instable (problème 1). |
| gerer-les-branches CA-25 | couvert | Assertions d'absence de Toast ancrées après un état observable, confirmations Cancel et Échap, saisie en ligne refusée. |

## Interface
| Écran · état · taille | Écart |
|---|---|
| History · menu `RefContextMenu`, largeur des entrées | conforme (`width: 100%; box-sizing: border-box`, asserté dans `checkout.spec.ts:120-128`) |
| Autres états et tailles | non recapturés |

## Suivi de la revue précédente
| # | Statut |
|---|---|
| 1 largeur des entrées | levé |
| 2 CA-6 incomplet | levé |
| 3 CA-22 incomplet | maintenu (test « Delete from origin » instable) |
| 4 CA-25 incomplet | levé |
| 5 README (mineur) | levé |
| 6 `operation-guard.spec.ts` (mineur) | levé |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `e2e/branch-remote-delete.spec.ts:158-187` | Échoue 3 fois sur 6 en répétition, 1 fois dans le groupé de 68. Pas de `setViewportSize` : taille par défaut 1280×720, alors que les tests voisins fixent 1500×900 ou 1920×1080. Menu ouvert, « Delete from origin » non cliqué. Pas la largeur des entrées (menu 253 px, `ReasonTip` n'ajoute pas de hauteur). Cause probable : `RefContextMenu.svelte` sans repli dans la fenêtre (`max-height: 240px` seul), entrée hors fenêtre à 720 px selon la position de la ref. Non mesuré. | Fixer le viewport comme les autres tests du fichier (1500×900), relancer avec `--repeat-each` sans échec. |

## Pour l'humain
- **pour information** : `RefContextMenu` ne se replie pas dans la fenêtre ; un menu ouvert près du bas d'un écran de 720 px peut avoir des entrées hors fenêtre. Défaut préexistant, non traité ici.
