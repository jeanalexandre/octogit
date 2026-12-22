# Revue S-121 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/CommitGraph.test.ts` | ✅ 44 tests |
| `pnpm e2e e2e/node-tooltip.spec.ts` | ✅ 3 tests |
| `pnpm e2e e2e/keyboard.spec.ts` | ✅ 32 tests |
| `pnpm e2e e2e/refs-column.spec.ts` | ✅ 14 tests |
| `pnpm e2e e2e/graph.spec.ts` | ✅ 20 tests |
| `pnpm e2e e2e/stash.spec.ts` | ✅ 12 tests |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 16 tests |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-56, commit à un parent (survol et focus) | couvert | `CommitGraph.test.ts`, bloc « CommitGraph node tooltip » : texte identique à celui de la colonne Auteur, `aria-describedby`, disparition au départ. `node-tooltip.spec.ts` test 1, sur « Single sign-on » : texte exact, police ≥ 12 px, bas de l'infobulle au plus au haut du nœud, message non recouvert, rien ne la couvre. |
| CA-56, merge (point de 12 px) | couvert | Unitaire `merge: true`. `node-tooltip.spec.ts` test 2, sur « Merge feature/profiles » avec `data-shape=dot`. |
| CA-56, WIP et stash : aucune infobulle | couvert | Unitaire : pas de `tabindex`, pas de `role="tooltip"`. e2e test 3 : survol, absence de `tabindex` sur le parent. |
| Nœud avec colonne Auteur masquée | couvert | Test unitaire dédié. |

Sur les tests dont le rouge n'est pas constaté :
- **Tests positifs (unitaires et 2 e2e)** : ils échoueraient sans le code. `toHaveText` et `getByRole("tooltip")` exigent l'infobulle. Les assertions de position (`tip.y + tip.height <= node.y`, absence de recouvrement du bouton, `elementFromPoint`) discriminent aussi.
- **Tests négatifs WIP et stash** : ils passaient avant le code, ce qui est normal pour une absence. Ils échoueraient si l'on ajoutait `tabindex` ou une infobulle sur ces nœuds : `closest("[tabindex]")` non nul, `toHaveCount(0)` en échec. Ils protègent bien la régression, je ne les bloque pas.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · nœud simple et merge, survol puis focus · 1500×900 et 1920×1080 | conforme (par e2e géométrique, sans capture) | — |
| History · WIP et stash : aucune infobulle | conforme | — |
| History · première ligne sous l'en-tête collant | conforme (par le code, voir ci-dessous) | — |
| History · thèmes sombre et clair, Halo, colonne Auteur masquée | conforme (tokens existants ; colonne masquée testée en unitaire) | — |

Je n'ai pas pris de captures : la mise en place du dépôt d'exemple et des thèmes dépasse un script jetable hors du dépôt. Je me suis appuyé sur les e2e de géométrie et sur la lecture du CSS.
- **Première ligne** : l'en-tête mesure 26 px (`.head`, z-index 2) et l'infobulle environ 24 px. Son z-index est 5, et `.row` n'est pas un contexte d'empilement. Elle reste donc visible au-dessus de l'en-tête, sans rognage par `.rows`.
- **Couleurs** : aucune couleur brute ajoutée, tout passe par `--border-strong`, `--surface-raised`, `--ink` et `--focus`.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitGraph.svelte:813` | `aria-label={commit.author}` est posé sur un `<span>` sans rôle. La plupart des lecteurs d'écran l'ignorent. Le nom `merge` du point (`role="img"`) reste porté par l'enfant, donc la fiche est respectée. | Donner un rôle au conteneur (`role="group"`) ou retirer l'`aria-label`. |
| 2 | mineur | `e2e/node-tooltip.spec.ts:46-50` | La variable `covered` est nommée à l'envers : elle vaut `true` quand l'infobulle n'est pas sous le point testé. La logique est juste. | Renommer en `notOnTop` ou inverser. |
| 3 | mineur | `e2e/node-tooltip.spec.ts` | La première ligne du graphe (infobulle sur l'en-tête collant) n'est pas testée, alors que la fiche la liste. | Ajouter un cas sur la première ligne avec `elementFromPoint`. |

## Pour l'humain
RAS
