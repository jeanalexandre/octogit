## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 (seul `src/lib/styles/tokens.test.ts` est rouge : jeton `rebase-squash` de S-99, décision de l'humain, hors story) |
| `pnpm test:js src/lib/components/CommitGraph.test.ts` | ✅ 23/23 |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 12/12 (aucun test instable) |
| Captures Playwright jetables (3 tailles × 2 thèmes, plus double-clic sur le séparateur) | ✅ prises. ❌ non ouvertes : lecture hors des dossiers de travail bloquée. Script dans `/private/tmp/claude/s95-shots/shots.mjs`. Port 1421 libéré. |

Le script de captures a dû tourner hors sandbox : Chromium échouait avec `MachPortRendezvousServer: Permission denied`, erreur du sandbox et non du code.

Rouge des tests sans rouge probant, jugé un par un :
- **Les 3 e2e de `wip-node.spec.ts` (écrits après le code).** Chacun échouerait si le critère n'était pas tenu : positions x des nœuds (`LANE` d'écart), coude (`d` en `…Q…H`), absence de `wip-link-gap`, bas du trait aligné sur la ligne de la courante, aucun `M`/`H` de lane au x du trait, `aria-valuenow` et boîte du séparateur identiques avant et après le WIP, `data-fade` présent puis absent après le double-clic (+`LANE`). Non bloquants.
- **Test unitaire « un arbre propre garde les lanes d'origine ».** Compare des positions chiffrées (30 px, 56 px, 4 px, `M42 17`) ; le test voisin avec `wip` donne d'autres valeurs. Non bloquant.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-39 | couvert | `CommitGraph.test.ts` : « WIP lane » (décalage des nœuds et arêtes, aucun tracé dans la lane du WIP, coude `H56`, arbre propre). `e2e/wip-node.spec.ts:39-139` : lanes à `LANE` d'écart, pointillés de la couleur du nœud, coude, arbre redevenu propre avec les lanes d'origine. |
| explorer-l-historique CA-54 | couvert | `CommitGraph.test.ts` (84, puis 84, puis 110 après double-clic). `e2e/wip-node.spec.ts:141-173` : séparateur et largeur inchangés, fondu visible, puis `+LANE` après double-clic. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · arbre propre puis WIP apparu · 1500×900, 1920×1080, 1280×720, thèmes sombre et clair | conforme sur les mesures DOM (e2e 1500×900 et 1280×720, deux thèmes pour le test de lane) ; captures prises mais non vues | — |
| History · lane coupée avec fondu, séparateur fixe, double-clic · 1500×900 et 1280×720 | conforme (e2e) | — |
| History · WIP sélectionné, Halo coché · toutes tailles | non vérifié à l'œil (hors e2e) ; le code ne change ni le cadre ni la lueur | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitGraph.svelte:360-372` (`path`) et `:346-352` (`wipLinkPath`) | La projection décale toute lane ≥ celle de la courante. Une arête horizontale d'un commit situé à une lane < courante vers une lane ≥ courante (second parent d'un merge, au-dessus de la ligne de la courante) traverse donc la lane du WIP, et le trait pointillé la croise. Le cas de la fiche (A, courante, B sans merge) est propre. | Si on veut « aucun croisement » dans tous les cas : interrompre le trait aux croisements, ou le dire dans le README. Non bloquant : CA-39 est écrit pour le scénario A / courante / B. |

## Pour l'humain
- **pour information** : captures non ouvertes (lecture hors des dossiers de travail bloquée) ; rendu du coude, contraste et fondu jugés seulement par les mesures de géométrie des e2e. Un coup d'œil humain sur la lane du WIP et le coude, en sombre et en clair, reste utile.
- **pour information** : pour un dépôt à merges, le trait du WIP peut croiser une arête horizontale (problème 1). C'était déjà le cas avant la story, sous une autre forme.
