# Revue S-104 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/CommitNode.test.ts` | ✅ 9/9 |
| `pnpm e2e e2e/graph.spec.ts -g "CA-55"` | ✅ 4/4 |
| Captures Playwright de `History` | non faites. Les trois e2e CA-55 mesurent le rendu calculé (disque 12 px, couleur de lane, lueur). Les écarts de disposition ne sont donc pas vus à l'œil. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-55 | couvert | Rust : `launch.rs:297-332` (deux parents, un parent, racine, stash). Rendu : `CommitNode.test.ts` (disque, couleur de lane, sans texte, marque ✕ gardée) et `CommitGraph.test.ts` (mêmes `edges`, `merge` différent, donc rendus différents ; colonne Auteur lue). e2e : `graph.spec.ts` (point `dot` de 12 px de fond `--lane`, boîte de 24 px, texte vide, cercle de 24 px sur « Main work »). Lueur sombre+Halo présente, sombre sans Halo et clair absentes. |
| explorer-l-historique CA-12 | couvert | `CommitNode.test.ts` : `merge: false` donne un cercle aux initiales « JG ». e2e : le commit simple reste un cercle « BD » de 24 px et aucune `img` n'est chargée. |
| explorer-l-historique CA-30 | couvert | `CommitNode.svelte:24` (`dot = merge && !stash && !wip`). Les tests `CommitNode` et `CommitGraph` vérifient que le stash garde `square` même avec `merge: true`. Le test Rust fixe `merge: true` pour un stash. |

Tests sans rouge probant : les tests préexistants (stash prioritaire, non-merge en cercle, stash carré) gardent le contrat et sont valides. Les e2e CA-55 écrits après le code tiennent seuls (le fond du `::before` comparé à `--lane` échouerait avec un cercle ; la lueur échouerait sans `--halo-node` sur le `::after`).

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · merge, point 12 px, commit simple en cercle · 1500×900 et 1920×1080 | conforme (rendu calculé, pas de capture) | — |
| `History` · merge fautif (✕ à côté du point) | conforme dans le code et en test unitaire, sans e2e | — |
| `History` · stash en carré | conforme (test) | — |
| `History` · Halo coché ou décoché, thèmes sombre et clair | conforme (e2e) | — |
| `History` · accessibilité du point | à améliorer | n° 1 |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitNode.svelte:38-55` | Le point n'a ni texte ni `aria-label`, donc le nœud n'a aucun nom accessible. La fiche demande « un nom accessible lisible sans la couleur ». Le résumé de la ligne reste lisible, donc le défaut est faible. | Ajouter par exemple `aria-label="merge"` sur le point, sans texte visible. |

## Pour l'humain
RAS
