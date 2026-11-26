**À corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/screens/History.test.ts src/lib/components/CommitGraph.test.ts` | ✅ 119 tests |
| `pnpm e2e e2e/graph-arrows.spec.ts` | ✅ 7 tests |
| Captures Playwright hors dépôt (WIP, commit, stash, SHA masquée, défilement sur 40 ↓, SearchBox, aux deux tailles), avec comptage de `[data-frame]` et de la ligne sélectionnée | ✅ toujours 1 cadre, sélection attendue. Serveur arrêté, port 1422 libre. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-36 | couvert | `CommitGraph.test.ts` : 1 cadre pour commit, stash et WIP. `e2e/graph-arrows.spec.ts:52-85` mesure les boîtes : bord gauche = colonne Graph, bord droit = dernière cellule, SHA masquée comprise. Le test composant « spans the grid » n'assert rien sur le cadre (jsdom sans layout) ; l'e2e le remplace. |
| explorer-l-historique CA-37 | couvert | `History.test.ts` : ↓↓↑↑ avec WIP, arbre propre, bornes sans bouclage, « Show matches only », Alt ignoré. e2e : ↓ répété ×40 avec `toBeInViewport({ratio:1})`. |
| explorer-l-historique CA-38 | **partiel** | Garde de saisie, menu des colonnes, sélecteur de branche, dialogue et `nav` de `BranchSidebar` testés. Le volet flottant de `BranchSidebar` n'a aucun test (problème 1). |

Contre-épreuve des tests CA-38 sans rouge : jugés sur le code, chacun passe par une branche de la garde (`OWN_ARROWS`, `OVERLAYS`) et échouerait sans elle.

## Interface
Tous les états et tailles (1500×900, 1280×720) conformes à ux.md et à la maquette.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/lib/screens/History.test.ts:1707-1740`, `src/lib/components/BranchSidebar.svelte:444` | CA-38 exige que ↑ / ↓ n'agissent pas quand le volet flottant de `BranchSidebar` est ouvert. Le volet (`data-flyout`) est hors du `<nav>` : seule la clause `[data-flyout]` de `OVERLAYS` (`History.svelte:472`) le protège. Aucun test ne l'ouvre. Retirer `[data-flyout]` laisserait tous les tests verts. | Test composant : panneau replié, clic sur un bouton de section pour ouvrir le volet, focus dans le volet, ↑ / ↓ : sélection et panneau inchangés. Vérifier qu'il échoue sans `[data-flyout]`. |

## Pour l'humain
- **pour information** : le test de dialogue de CA-38 utilise un `div role="dialog"` fabriqué. Aucun vrai dialogue de l'application n'est testé avec les flèches. La garde générique tient, mais ce test seul ne le prouve pas pour un dialogue réel.
