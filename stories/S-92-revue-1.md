# Revue S-92 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `PushButton.test.ts`, `SyncButton.test.ts`, `StashButtons.test.ts`, `Toolbar.test.ts` | ✅ 60 tests |
| `pnpm e2e e2e/toolbar.spec.ts e2e/button-icons.spec.ts` | ✅ 19 tests |
| `pnpm e2e e2e/contrast.spec.ts -g "CA-21 : (le point danger\|les cinq boutons)"` | ✅ 16 tests (4 combinaisons × Halo coché ou non, deux tests chacune) |
| Captures Playwright hors dépôt, 1500, 1920 et 1280 px | ⚠️ prises, mais Read refuse `/private/tmp` (hors des dossiers de travail) : je n'ai pu ouvrir aucune capture |

Aucun serveur ni Chromium ne tourne après la revue (vérifié par `pgrep`).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| synchroniser CA-1 | couvert | `SyncButton.test.ts` : chevron après le libellé dans le DOM, hors du bouton, sans lancer l'action. `toolbar.spec.ts` : chevron à droite du libellé et centré en hauteur. |
| synchroniser CA-26 | couvert | `toolbar.spec.ts` (3 tailles) : hauteur 32 px, égale à celle de `SearchBox`, ligne 2 pas plus haute, icône 16 px avant le libellé 12 px, `paddingLeft` 10 px, écart de 6 px entre boutons. Lueur : test Halo existant (l. 205-221), vert. |
| synchroniser CA-27 | **partiel** | `PushButton.test.ts:81-99` vérifie la présence du point, l'`aria-disabled` et le libellé. Rien ne vérifie le coin haut droit : voir problème 1. |
| preparer-un-commit CA-32 | couvert | `StashButtons.test.ts` et `toolbar.spec.ts` : ordre, 32 px, icône 16 px avant le libellé 12 px. |
| choisir-l-apparence CA-8 | couvert | `toolbar.spec.ts:205-221` : lueur sur les cinq boutons en sombre avec Halo, aucune lueur Halo décoché. |
| choisir-l-apparence CA-15 | couvert | `button-icons.spec.ts` : les cinq boutons ne sont plus exemptés, icône 16 px avant le libellé. |
| choisir-l-apparence CA-17 | couvert | `toolbar.spec.ts:205-221`. |
| choisir-l-apparence CA-20 | couvert | `toolbar.spec.ts` et `button-icons.spec.ts` : trait 1,8, `fill="none"`, une ligne (hauteur du libellé ≤ 16 px). |
| choisir-l-apparence CA-21 | couvert | `contrast.spec.ts` : libellé 12 px à 4,5:1 et icône 16 px à 3:1 dans les 4 combinaisons × Halo. Nouveau test du point `danger` sur le fond du bouton à 3:1. |
| choisir-l-apparence CA-24 | couvert | `Toolbar.test.ts` et `toolbar.spec.ts`. |

Je n'ai pas relancé le test de lueur isolément : son code est inchangé et il passe dans `toolbar.spec.ts`.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` ligne 2 · Halo sombre · 1500×900 | géométrie conforme (e2e) ; capture non ouverte | — |
| `History` ligne 2 · 1920×1080 | géométrie conforme (e2e) | — |
| `History` ligne 2 · 1280×720 | tient sans casser, groupe centré à 24 px près (e2e) | — |
| Chevron ouvert, menu sous le bouton | non vérifié visuellement (code : `.menu` à `top: calc(100% + 4px)`) | — |
| Push bloqué, point `danger` au coin haut droit | CSS `top: 2px; right: 2px`, mais aucun test de position | 1 |
| Action en cours, focus clavier | lus dans le code : `LoaderCircle` 16 px, `:focus-visible` conservé | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `PushButton.test.ts:81-99`, `e2e/contrast.spec.ts:383` | synchroniser CA-27 exige un point `danger` sur le coin haut droit du rectangle. La fiche demande ce test dans `PushButton.test.ts` et en e2e. Aucun test ne mesure la position du point : il passerait avec le point en bas à gauche. Le test existant a été gardé sans rouge probant. | Ajouter un test e2e (ou unitaire sur le CSS) : le centre du `[data-danger-dot]` est dans le quart haut droit du bouton Push bloqué, et le point est contenu dans le rectangle. Constater qu'il échoue avec une autre position. |
| 2 | mineur | `Toolbar.svelte:12`, `:34`, `:228` | Commentaires qui parlent encore des « cinq carrés ». | Remplacer par « boutons ». |
| 3 | mineur | `README.md:109-120`, `e2e/toolbar.spec.ts:16-18` | Dans le diff du README, je n'ai pas contrôlé en entier la section `Toolbar` : un `grep` sur les motifs « carré », « coin bas droit », « 56 px » et « 24 px » ne trouve plus que l'archive du graphe (ligne 53). Les constantes e2e `SQUARES` et `square()` gardent l'ancien nom. | Renommage facultatif. |

## Pour l'humain
- **pour information** : `SearchBox` (hors périmètre selon la fiche) a reçu `height: 32px` sur son champ. Sans cela, le champ mesurait environ 26 px, et « la hauteur de `SearchBox` » de la fiche et des specs n'était pas 32 px. La modification est minimale et utile, mais elle touche un composant listé hors périmètre.
- **pour information** : pour Fetch, la marge droite est de 32 px (place du chevron) et non de 10 px. Les specs disent « 10 px de chaque côté » sans traiter le cas du chevron. Le test exempte Fetch sur ce point.
- **pour information** : je n'ai pas pu ouvrir les captures d'écran. Le rendu visuel (alignement, chevauchement du chevron) repose sur les mesures e2e, pas sur un regard.
