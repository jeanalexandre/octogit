# Revue S-75 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/styles/halo.test.ts` | ✅ 10 tests |
| `pnpm e2e e2e/appearance.spec.ts -g "CA-41"` | ✅ 1 test (sombre Halo coché, sombre décoché, clair) |
| `pnpm e2e e2e/keyboard.spec.ts -g "CA-17"` | ✅ 4 tests, dont le nouveau test CA-17 (Neon et Kraken) |
| Captures (Playwright jetable) | ✅ vite lancé par le script puis arrêté ; plus de vite ni de pont de test |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| choisir-l-apparence CA-8 | couvert | `e2e/appearance.spec.ts` (test CA-41 / CA-8) : styles calculés des éléments du graphe. `src/lib/styles/halo.test.ts` : jetons tous à `none` par défaut, tous une lueur sombre + Halo coché. Étiquettes pleines et boutons : `tokens.css:130-133`, `src/app.css:36-51`. |
| choisir-l-apparence CA-17 | couvert | `e2e/keyboard.spec.ts` (test CA-17) : `box-shadow` calculé de « Open folder… » (brand) et « Hard reset » (danger), au repos puis au focus clavier, Neon et Kraken. Flou + étalement ≥ 8 px, alpha ≥ 0,6. `--halo-danger` passe de 55 % à 70 % (`tokens.css:132`). |
| explorer-l-historique CA-41 | couvert | `e2e/appearance.spec.ts` : lane, nœuds commit, WIP et stash (`::after`), ligne de commit (`[data-trait]`), colonne des refs (`::before`), cadre et trait WIP. Différent de `none` en sombre Halo coché, `none` en sombre décoché et en clair. |

Preuve des tests sans rouge constaté : chacun lit un style calculé dans le navigateur et exige une valeur différente de `none` (ou ≥ 8 px / 0,6) en sombre avec Halo, et `none` dans les deux autres états. Sans les jetons ajoutés, le CA-41 échoue ; sans le passage de `--halo-danger` à 70 %, le CA-17 échoue sur l'alpha.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · sombre Halo coché, Neon · 1500×900 et 1280×720 | conforme | — |
| `History` · sombre Halo coché, Kraken · 1500×900 | conforme | — |
| `History` · sombre Halo décoché · 1500×900 | conforme : aucune lueur | — |
| `History` · clair | non capturé ; aucune lueur vérifiée par styles calculés (e2e CA-41) | — |
| Boutons `brand` / `danger` et focus clavier · sombre | conforme, cumul S-56 conservé | — |

## Problèmes
Aucun.

## Pour l'humain
RAS
