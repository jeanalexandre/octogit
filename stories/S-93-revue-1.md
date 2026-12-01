# Revue S-93 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 (`tokens.test.ts` rouge sur `main` aussi, décision de l'humain n°2) |
| `pnpm test:js src/lib/styles/halo.test.ts` | ✅ 14/14 |
| Mesure de pixels hors dépôt (`/private/tmp/claude/s93/measure.mjs`, Chromium, fond noir, valeurs en % de blanc) | voir problème 1 |

Résultats de la mesure, en pixels à partir du bord :
- `box-shadow` à deux couches de flou 8 px (pleine + 40 %), tel que posé pour les boutons, le focus, les nœuds et les étiquettes :
  - Nœud rond : 48, 39, 29, 22, 15, 9, 5, 3, 1, 0 (nul à 9 px).
  - Étiquette arrondie : 53, 43, 34, 25, 18, 12, 7, 4, 2, 1, 0 (nul à 10 px).
  - La lueur est ronde, arrondie et décroissante, sans plateau, et le bord mesure environ 50 à 55 % au premier pixel. Jugée conforme.
- `--halo-lane`, trois `drop-shadow(0 0 8px currentColor)` chaînés, sur un trait de 2 px :
  - 44, 44, 42, 41, 39, 37, 35, 32, 29 (px 8), 27, 24, 21, 19, 16, 14, 12, 10 (px 16), 9, 7, 5, 5, 4, 3, 2, 2, 2, 2 (px 26), 1, 1, 0 (px 29).
  - Un seul `drop-shadow` de 8 px donne 10, 10, 9, 9, 8, 7, 7, 6, 5, 4, 4, 3, 2, 2, 2, 1, 1, 0 (nul à 17 px).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| choisir-l-apparence CA-25 (liste du plan : étiquettes, boutons, focus, lanes, nœuds) | partiel | Étiquettes, boutons, focus, nœuds : mesure conforme. Lanes : la lueur dépasse 8 px (problème 1). |
| choisir-l-apparence CA-17 | couvert | `halo.test.ts:57-69` ; `e2e/keyboard.spec.ts:878-895` ; `e2e/toolbar.spec.ts:222-228`. |
| choisir-l-apparence CA-24 | couvert | `e2e/toolbar.spec.ts:222-228` (lueur de Branch). La forme vient de S-92. |

Les quatre éléments exclus (lignes de commit, colonne des refs, cadre de sélection, trait du WIP) gardent leur lueur actuelle (décision n°1).

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · sombre, Halo coché · 1500×900, 1920×1080, 1280×720 | écart (lanes) | 1 |
| Étiquettes, boutons de la `Toolbar`, focus, nœuds · sombre, Halo coché | conforme (mesure isolée sur rendu Chromium, pas de capture de l'application) | — |
| Thème clair ou Halo décoché | conforme (jetons à `none`) | — |

## Suivi de la revue précédente
Sans objet (passage 1).

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/lib/styles/tokens.css:135-136` (`--halo-lane`) | Trois `drop-shadow(0 0 8px currentColor)` chaînés : les flous se composent. Lueur encore à 5 % à 20 px et à 1-2 % jusqu'à 29 px du trait. CA-25 (b) exige des pixels identiques au-delà de 8 px, et (c) 0 à 8 px. Lueur aussi coupée net à 8 px du cadre `.lanes` par `overflow-clip-margin` (arête visible). | Lueur de lane de 8 px au plus, nulle à 8 px du trait, sans reliquat. Choisir un empilement qui ne compose pas ses flous (un seul `drop-shadow` de rayon réduit, ou autre construction), puis le mesurer. Cible : environ 60 % au bord, 0 à 8 px. |
| 2 | bloquant | `src/lib/styles/halo.test.ts:69-74` | Le test « lane glow » vérifie seulement que chaque `drop-shadow` est de 8 px ; il laisse passer le chaînage qui dépasse 8 px. | Une assertion qui échouerait si la lueur dépassait 8 px, alignée sur la solution retenue au problème 1. |

## Pour l'humain
- **pour information** : un trait de lane de 2 px ne peut pas atteindre 60 % au bord avec un `drop-shadow` simple (un seul filtre donne environ 10 % au bord). Le dégradé d'une lane mince sera plus faible que celui d'un bouton ou d'une étiquette, sauf rendu différent. À arbitrer à l'œil une fois le problème 1 corrigé.
