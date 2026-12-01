# Revue S-93 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 (`tokens.test.ts` rouge, décision de l'humain n°2) |
| `pnpm test:js src/lib/styles/halo.test.ts` | ✅ 14/14 |
| `pnpm e2e e2e/toolbar.spec.ts` | ✅ 11/11 |
| `pnpm e2e e2e/keyboard.spec.ts` | ✅ 32/32 |
| Mesure de pixels hors dépôt (`/private/tmp/claude/s93/lane2.mjs`, Chromium, fond noir, trait SVG de 2 px, 3 `drop-shadow(0 0 2px)` chaînés) | 83, 72, 56, 37, 22, 11, 6, 3, 1 (px 8), 0 dès le 9e pixel |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| choisir-l-apparence CA-25 (liste du plan) | couvert (vérification manuelle, `stack.md`) | Étiquettes, boutons, focus, nœuds : mesure du passage 1 (nulle à 9-10 px). Lanes : nulle à 9 px, décroissante, sans plateau ; test « lane glow » la borne. |
| choisir-l-apparence CA-17 | couvert | `halo.test.ts` ; `e2e/keyboard.spec.ts` ; `e2e/toolbar.spec.ts` |
| choisir-l-apparence CA-24 | couvert | `e2e/toolbar.spec.ts` (lueur de Branch) |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | `tokens.css:135-137` : 3 `drop-shadow(0 0 2px currentColor)`, 0 à 9 px du trait (29 px avant). |
| 2 | levé | `halo.test.ts:73-81` borne la somme des carrés des rayons à 12 ; les anciens 3 x 8 px donnent 192 et échoueraient. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/styles/tokens.css:135-137` | Au bord d'un trait de 2 px, la lueur de lane mesure 72 à 83 %, au-dessus des 60 % de CA-25 (c). | Pas de correction exigée : un trait fin ne permet pas mieux avec un `drop-shadow` simple. À régler à l'œil. |

## Pour l'humain
- **pour information** : la lueur des lanes est plus vive au bord (72 à 83 %) que celle des boutons et étiquettes (60 %). C'est le prix d'une lueur nulle à 8 px sur un trait de 2 px. À juger à l'œil, Halo coché. Une baisse de l'intensité demanderait un autre empilement.
