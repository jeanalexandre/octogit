# Revue S-92 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm e2e e2e/toolbar.spec.ts -g "CA-27"` | ✅ 1 test (position du point `danger`) |
| `git grep` sur « carré », « SQUARES » et « 56 px » dans `src/lib/components`, `e2e` et `README.md` | ✅ plus aucun reste d'ancien nom ou d'ancienne mesure, sauf le graphe (`README.md:53`, `refs.spec.ts:92`, `CommitGraph`, `CommitNode`), qui est hors story, et un commentaire de comparaison avec l'ancienne largeur (`toolbar.spec.ts:121-122`) |

Les passes 1 de `Toolbar`, `SyncButton`, `StashButtons`, `button-icons`, `contrast` (libellé, icône) et de la lueur (`toolbar.spec.ts:205-221`) n'ont pas changé : je ne les relance pas. Aucun processus `vite` ne tourne après ma revue (vérifié par `pgrep`).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| synchroniser CA-1 | couvert | Passage 1, inchangé : `SyncButton.test.ts` et `toolbar.spec.ts` |
| synchroniser CA-26 | couvert | Passage 1, inchangé : `toolbar.spec.ts` |
| synchroniser CA-27 | couvert | `PushButton.test.ts:81-99` (point, `aria-disabled`, libellé). `toolbar.spec.ts:227-253` : le point est contenu dans le rectangle du bouton, son centre est dans le quart haut droit. Passe. Le rouge par mutation du CSS est constaté chez `dev`. L'assertion échouerait avec un point en bas ou à gauche. |
| preparer-un-commit CA-32 | couvert | Passage 1, inchangé |
| choisir-l-apparence CA-8 | couvert | Passage 1, inchangé |
| choisir-l-apparence CA-15 | couvert | Passage 1, inchangé |
| choisir-l-apparence CA-17 | couvert | Passage 1, inchangé |
| choisir-l-apparence CA-20 | couvert | Passage 1, inchangé |
| choisir-l-apparence CA-21 | couvert | `contrast.spec.ts` : libellé 12 px et icône 16 px sur les cinq boutons, point `danger` à 3:1 dans les quatre combinaisons |
| choisir-l-apparence CA-24 | couvert | Passage 1, inchangé |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` ligne 2 · 1500×900, 1920×1080, 1280×720 | conforme (géométrie e2e, passage 1) | — |
| Push bloqué, point `danger` au coin haut droit | conforme (test de position ajouté) | — |
| Chevron ouvert, action en cours, focus clavier | lus dans le code, inchangés depuis le passage 1 | — |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | `toolbar.spec.ts:227-253` mesure la position du point `danger` et passe. L'assertion sur le quart haut droit échouerait avec un autre coin. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun. Les deux mineurs du passage 1 (commentaires « carrés » de `Toolbar.svelte`, noms `SQUARES`) sont traités. | — |

## Pour l'humain
- **pour information** : je n'ai toujours pas pu ouvrir de capture d'écran (Read refuse `/private/tmp`). Le rendu visuel repose sur les mesures e2e. Les points « pour information » du passage 1 (`SearchBox` à `height: 32px` hors périmètre, marge droite de 32 px de Fetch pour le chevron au lieu de 10 px) restent valables.
