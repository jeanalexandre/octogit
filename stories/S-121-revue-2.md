# Revue S-121 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js src/lib/components/CommitGraph.test.ts` | ✅ 44 tests |
| `pnpm e2e e2e/node-tooltip.spec.ts` | ✅ 4 tests |

Les autres e2e liés (`keyboard`, `refs-column`, `graph`, `stash`, `wip-node`) n'ont pas été relancés. Les trois mineurs du passage 1 ne touchent que `role="group"` sur le nœud, un renommage de variable et un test ajouté. Le diff de ce passage ne change donc rien à leur comportement.

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-56, commit à un parent (survol et focus) | couvert | Inchangé depuis le passage 1 : `CommitGraph.test.ts`, bloc « CommitGraph node tooltip », et `node-tooltip.spec.ts` test 1. |
| CA-56, merge (point de 12 px) | couvert | Unitaire `merge: true` et `node-tooltip.spec.ts` test 2. |
| CA-56, WIP et stash : aucune infobulle | couvert | Unitaire (pas de `tabindex`, pas de `role="tooltip"`) et `node-tooltip.spec.ts` test 4. |
| CA-56, nœud avec la colonne Auteur masquée | couvert | Test unitaire dédié. |
| Première ligne sous l'en-tête collant (fiche, « Interface à vérifier ») | couvert | `node-tooltip.spec.ts` test 3 (voir ci-dessous). |

**Test sans rouge probant : « l'infobulle de la première ligne reste visible au-dessus de l'en-tête collant ».** Je ne le bloque pas. Il vérifie d'abord que l'infobulle chevauche l'en-tête : `tip.y < head.y + head.height`. Il vérifie ensuite que `elementFromPoint` au centre de l'infobulle renvoie l'infobulle elle-même. L'infobulle a `z-index: 5` (`CommitGraph.svelte:1424`) et l'en-tête `z-index: 2` (l. 1053). Avec un z-index de l'infobulle à 2 ou moins, l'en-tête passerait devant et `elementFromPoint` renverrait un élément de l'en-tête, donc le test échouerait. Le test discrimine bien. Je n'ai pas fait de contre-épreuve par mutation : le lecteur de l'e2e et la lecture du CSS suffisent.

## Suivi des mineurs du passage 1
- **Mineur 1, levé.** Le conteneur du nœud a maintenant `role="group"` (`CommitGraph.svelte:813`), donc l'`aria-label` porte sur un élément qui a un rôle.
- **Mineur 2, levé.** La variable `covered` n'existe plus. `checkTip` utilise `apart` (`e2e/node-tooltip.spec.ts:40`), qui vaut `true` quand l'infobulle ne recouvre pas le message.
- **Mineur 3, levé.** Le test de la première ligne est ajouté (`e2e/node-tooltip.spec.ts:90-105`).

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · nœud simple et merge, survol et focus · 1500×900 et 1920×1080 | conforme (e2e de géométrie, sans capture) | — |
| History · WIP et stash : aucune infobulle | conforme | — |
| History · première ligne sous l'en-tête collant | conforme (e2e `elementFromPoint`) | — |
| History · thèmes, Halo, colonne Auteur masquée | conforme (aucune couleur brute ajoutée ; colonne masquée testée en unitaire) | — |

Je n'ai pas pris de captures. Comme au passage 1, le jugement repose sur les e2e de géométrie et sur la lecture du CSS.

## Problèmes
Aucun.

## Pour l'humain
RAS
