# Revue S-74 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/CommitGraph.test.ts src/lib/components/RefLabel.test.ts src/lib/refLabels.test.ts` | ✅ 43 tests passent |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 8 tests passent (2 tailles, 2 thèmes pour CA-39, arbre propre, CA-40) |
| Captures Playwright jetables (`wip-crossing`, `branches` avec `feature/profiles` courante, lane réutilisée ; 1500×900 et 1280×720 ; sombre et clair) | ✅ ouvertes et comparées à `ux.md` et à la maquette. L'application a démarré par le script, et aucun processus ne reste (`pgrep` vide). |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-39 | couvert | `CommitGraph.test.ts` : trait, hauteur, `--lane`, ordre après les lignes, lignes hors zone rendue, arbre propre, commit en tête. `e2e/wip-node.spec.ts:30-99` : nœud en pointillés sans initiales, `stroke-dasharray`, couleur du trait égale à celle du nœud, ordre de rendu, contour de la couleur du fond, tronçon de la lane croisée, extrémités du trait. Le croisement est aussi visible sur les captures zoomées : la lane orange et le fil de `b` s'interrompent. |
| explorer-l-historique CA-40 | couvert | `RefLabel.test.ts` (icône `current` et pas `local`, `data-current`, autre locale et `origin/…` inchangées), `refLabels.test.ts` (seule la locale courante est marquée), `e2e/wip-node.spec.ts:101-128` (cible, nuage conservé, graisse ≥ 600 contre < 600, `BranchSidebar` sans cible). |

Tests sans rouge probant :
- **Test `RefLabel` « autre locale et origin/… inchangées »** : il fixe le comportement existant et ne peut pas être rouge avant le code. La non-régression de `origin/…` est aussi tenue par `refLabels.test.ts` (seules les branches locales sont marquées) et par l'e2e. Non bloquant.
- **e2e `wip-node.spec.ts`** : écrits après le code, mais ils échoueraient sans le critère. Sans la couche `data-wip-link`, le contour `wip-link-gap`, l'ordre DOM ou la cible, les locators et les comparaisons de couleur, de graisse et de position échouent.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · WIP + trait, autre lane croisée · 1500×900 sombre et clair | conforme : cercle vide en pointillés sans initiales, trait pointillé de la couleur de la courante, passe devant, lane interrompue | — |
| History · WIP + trait · 1280×720 sombre et clair | conforme | — |
| History · arbre propre · 1500×900 et 1280×720 | conforme : ni nœud ni trait (e2e) | — |
| History · `RefLabel` courante ◎ en gras, `main` locale, `origin/…` sur le même commit · 1280×720 et 1500×900, sombre et clair | conforme : ◎ à la place de l'ordinateur, nom en gras, nuage conservé, autres étiquettes en graisse normale | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitGraph.svelte` (`.wip-link-gap`, `stroke-width: 6`, `stroke: var(--surface)`) | Dans le thème sombre, la bande du contour de la couleur du fond se devine faiblement le long du trait, sur les lignes teintées. Le thème clair n'a pas ce défaut. Ni `ux.md` ni la maquette n'imposent un rendu précis. | Au choix : vérifier que le fond du contour correspond à celui de la colonne du graphe dans le thème sombre. |

## Pour l'humain
- **pour information** : la graisse de base de toutes les `RefLabel` passe de 600 à 400, et seule la courante est à 700. Les étiquettes distantes, de tag et de stash perdent donc du poids. La fiche l'autorisait (« relire le style ») et CA-40 demande « non gras » pour les autres. La maquette garde 600 pour les autres étiquettes et 800 pour la courante, sans imposer le style.
