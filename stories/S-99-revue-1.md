# Revue S-99 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `rebasePlan.test.ts`, `InteractiveRebase.test.ts`, `contrast.test.ts`, `tokens.test.ts` | ✅ 92 tests passent |
| `pnpm e2e e2e/interactive-rebase.spec.ts -g "CA-20"` | ✅ 2 passent (1500×900 et 1280×720) |
| `pnpm e2e e2e/contrast.spec.ts -g "CA-26"` | ✅ 8 passent (quatre combinaisons, Halo coché et décoché) |
| Script de captures jetable (`pnpm dev:web` sur le port 1422, arrêté dans un `finally`) | ✅ 7 captures prises. `lsof` ne voit plus rien sur le port 1422. Chromium lancé hors sandbox pour ce seul script. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| nettoyer-une-branche CA-20 : couleur du sélecteur et barre de 3 px par action, bande de lane intacte | couvert | `e2e/interactive-rebase.spec.ts`, « CA-20 : couleur d'action » (styles calculés). Code : `RebaseTodoList.svelte:200-243`. |
| CA-20 : « Before » porte la même barre, suivie au changement d'action, au déplacement et au Reset ; « After » sans barre | couvert | `rebasePlan.test.ts`, `InteractiveRebase.test.ts` (2 tests CA-20), e2e. |
| CA-20 : lisible sans la couleur | couvert | `InteractiveRebase.test.ts` (« readable without its color ») et e2e. |
| choisir-l-apparence CA-26 : valeurs de `rebase-squash` | couvert | `tokens.test.ts`, `tokens.css`. |
| CA-26 : contraste 4,5:1 sur `surface`, `surface-raised`, `selection` | couvert | `contrast.test.ts` ; e2e `contrast.spec.ts` (CA-26). |
| CA-26 : la valeur change avec le thème et la palette | couvert | `e2e/contrast.spec.ts`. |

Les tests transmis sans rouge probant prouvent leur critère (valeurs attendues distinctes par action ; `before.items` suit le plan, `after.items` sans action).

## Interface
Valeurs calculées vérifiées seulement ; captures non ouvertes (Read refuse le dossier du scratchpad). Aucun écart mesuré.

## Problèmes
Aucun bloquant, aucun mineur.

## Pour l'humain
- **à décider** : captures non vues à l'œil, seulement des mesures de styles calculés. Un coup d'œil sur la composition à 1280×720, en Kraken clair et Halo coché, reste à faire.
