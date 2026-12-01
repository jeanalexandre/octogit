# Revue S-94 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `laneBranch.test.ts`, `CommitGraph.test.ts`, `RefLabel.test.ts`, `halo.test.ts`, `History.test.ts` | ✅ 181 tests |
| `pnpm e2e e2e/graph.spec.ts e2e/refs-column.spec.ts e2e/contrast.spec.ts` | ✅ 110 tests |
| Captures Playwright (script jetable, hors dépôt) | générées mais illisibles par le reviewer (lectures hors des dossiers de travail bloquées) ; repli sur les assertions de style calculé et le code |
| Processus après revue | ✅ aucun processus sur le port 1421 |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-9 | couvert | `e2e/graph.spec.ts` : couleurs calculées des segments comparées à `color-mix(--lane N %, --surface)` ; bord gauche du segment graphe ≈ centre du nœud ; segment message contigu ; `.trait` absent ; lanes voisines différentes ; SVG au-dessus de la bande ; WIP et stash testés. |
| explorer-l-historique CA-50 | couvert | `.row:hover` pose les variables 24/12 % (18/9 % en clair), sans `box-shadow`, `outline` ni bordure. `graph.spec.ts` : survol, retour au repos, ligne sélectionnée, Halo coché ; `appearance.spec.ts` : `bandShadows` = `none` ; `halo.test.ts`. |
| explorer-l-historique CA-51 | couvert | `refs-column.spec.ts` : survol et focus affichent le rappel (fond transparent, contour à 50 %, encre `muted`), retiré à la sortie ; double-clic sans effet ; clic droit sans menu ; aucun rappel sur ligne avec `RefLabel` ni sans branche atteinte. `contrast.spec.ts` : 4,5:1 dans les 4 apparences. `laneBranch.test.ts` : premier parent suivi, second ignoré, tags et stashes ignorés, locale avant distante. |

Tests sans rouge constaté (`laneBranch.test.ts`, e2e de `graph`, `refs-column`, `contrast`) : jugés probants (module nouveau, repères `[data-band-graph]`, `data-band`, `[data-ref-recall]` inexistants avant, valeurs exactes de `color-mix`).

## Interface
Toutes les combinaisons de la fiche : conforme (preuve par styles calculés ; captures non lues).

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `CommitGraph.svelte` (`recallFor`, `commits.findIndex`) | Calcul à la demande pour la seule ligne survolée ou focalisée, conforme à la fiche ; coût linéaire en `index` par survol, acceptable à 10 000 lignes. | Rien d'obligatoire. À mesurer si un lag de survol apparaît. |

## Pour l'humain
- **à décider** : CA-41 de la spec cite toujours « les lignes de commit » parmi les éléments qui portent une lueur avec Halo. `dev` a supprimé `--halo-row` et le trait, et les tests interdisent toute lueur sur la bande et la ligne. Il a gardé la lueur de la colonne des refs, seulement sur le fil `wire` (`--halo-refs` devient une lueur extérieure de 8 px). Soit le sens voulu est « plus de lueur sur les lignes » et CA-41 doit être amendée, soit une autre forme de lueur est attendue.
- **pour information** : captures d'écran non lues par le reviewer ; écart visuel éventuel non vu à l'œil.
