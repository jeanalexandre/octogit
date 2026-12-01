**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-96 test:js src/lib/components/CommitGraph.test.ts src/lib/screens/History.test.ts` | ✅ 147 tests passés |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-96 e2e e2e/deselect.spec.ts` | ✅ 7 passés |

## Critères d'acceptation
Aucun test de critère n'a de rouge constaté. Jugés sur leur contenu : chacun échouerait si le comportement était absent ou faux.

| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-48, clic simple isolé | couvert | `CommitGraph.test.ts` : rien à 100 ms, `ondeselect` une seule fois après 500 ms, `onselect` jamais appelé. `History.test.ts` : le panneau, le cadre et `aria-current` disparaissent. `deselect.spec.ts` : mêmes parcours sur le commit et sur le WIP. |
| CA-48, resélection par clic ou par la recherche | couvert | `History.test.ts` et `deselect.spec.ts`. |
| CA-48, double-clic, clic puis clic sur une `RefLabel`, Entrée | couvert | `CommitGraph.test.ts` : le second clic et `dblclick` annulent la minuterie, `detail` 0 ne désélectionne pas. `History.test.ts` : panneau échantillonné à chaque événement. `deselect.spec.ts` : double-clic sur la ligne et sur une `RefLabel`. |
| CA-49 | couvert | `History.test.ts` et `deselect.spec.ts`. |
| organiser-l-espace CA-22 | couvert | `deselect.spec.ts`, aux trois tailles : largeurs inchangées, message élargi de 340 px, graphe au bord droit, panneau de retour à 340 px, zéro poignée. |

## Interface
Pas de captures (le diff ne touche ni CSS ni balisage) ; mesures e2e aux trois tailles. Thèmes clair/sombre et colonne SHA masquée non contrôlés à l'œil.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitGraph.svelte` (`DOUBLE_CLICK = 350`, `clickRow`) | Fenêtre de 350 ms fixe. Un double-clic OS plus lent (jusqu'à environ 500 ms) laisse la minuterie expirer : la ligne est désélectionnée puis resélectionnée, le panneau clignote. | Pour information, sans correction exigée. Élargir la fenêtre ou la dériver du réglage système. |

## Pour l'humain
- **pour information** : la fenêtre de double-clic est codée en dur à 350 ms. Le panneau peut clignoter pendant un double-clic lent, selon le réglage de vitesse de l'OS. La spec ne fixe aucune durée.
