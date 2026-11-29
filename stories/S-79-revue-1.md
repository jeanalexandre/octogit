# Revue S-79 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/ThemeSwitch.test.ts` | ✅ 10/10 |
| `pnpm test:js src/lib/components/SearchBox.test.ts` | ✅ 10/10 |
| `pnpm e2e` sur appearance, search, contrast, button-icons, keyboard | ✅ 133/133, aucun test instable |
| Mesure de géométrie (script jetable hors dépôt, 1500×900, 1920×1080, 1280×720) | ✅ champ `SearchBox` à 170 px, 3 radios de 24×24 px, trait à 1,8 px, infobulle « Dark » au survol, aucun débordement horizontal |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| choisir-l-apparence CA-1 | couvert | `ThemeSwitch.test.ts`, `appearance.spec.ts`, `contrast.spec.ts` (fond plein ≥ 3:1). L'absence de `ThemeSwitch` hors `History` est un fait de montage préexistant, non modifié. |
| choisir-l-apparence CA-2 | couvert | `ThemeSwitch.test.ts` : un clic sur chaque nom appelle `onchange` avec `light`, `dark`, `system` |
| explorer-l-historique CA-17 | couvert | `SearchBox.test.ts`, `search.spec.ts` (170 px, à droite du groupe Actions, loupe), Cmd+F existant |
| choisir-l-apparence CA-19 | couvert | `ThemeSwitch.test.ts`, `appearance.spec.ts` |
| choisir-l-apparence CA-20 | couvert | `ThemeSwitch.test.ts`, `SearchBox.test.ts` (`stroke-width` 1.8, `fill` none) |
| choisir-l-apparence CA-21 | couvert | `contrast.spec.ts`, 4 combinaisons × Halo |
| À confirmer 1 (décision 1b) | couvert | `SearchBox.test.ts` ; CA-18, 19, 21, 22 toujours verts |

## Tests sans rouge probant
- `ThemeSwitch.test.ts`, clic sur chaque icône (CA-2) : prouve le critère (inversion sun/moon ferait échouer). Non bloquant.
- `SearchBox.test.ts`, contrôles toujours affichés : non-régression de la décision 1b. Non bloquant.
- e2e `appearance`, `search`, `contrast` : assertent des valeurs mesurées, ne passent pas à vide. Verts et stables.

## Interface
Contrôle par mesures de géométrie dans Chromium (captures illisibles hors dossiers de travail) : conforme à `ux.md` aux trois tailles, menu de la flèche inchangé, contraste 3:1 en e2e.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/ThemeSwitch.svelte:228-242` | À 1280, 1500 et 1920 px, le bas de l'infobulle (y=69) recouvre de 2 px le haut de `SearchBox` (y=67) de la ligne 2. `z-index` 30, sans `pointer-events`, rien de bloquant. | Optionnel : réduire le décalage `top` de l'infobulle pour qu'elle ne chevauche plus la ligne 2. |
| 2 | mineur | `src/lib/components/ThemeSwitch.svelte:217-220` | Cibles des icônes de 24×24 px. `ux.md` n'impose pas de taille minimale. | Rien d'obligatoire. |

## Pour l'humain
- **pour information** : la fiche liste `button-icons.spec.ts` et `keyboard.spec.ts` comme tests à adapter. Le diff ne les modifie pas, ils passent tels quels.
- **pour information** : l'absence de `ThemeSwitch` hors `History` (CA-1) n'a pas de test e2e ajouté, bien que la fiche le prévoie. Elle tient au montage dans `History`, que ce diff ne change pas.
