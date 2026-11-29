# Revue S-77 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/Toast.test.ts` | ✅ 12 tests |
| `pnpm test:js src/lib/styles/contrast.test.ts` | ✅ 41 tests |
| `pnpm e2e e2e/toast.spec.ts` | ✅ 6 tests |
| `pnpm tauri build` | ✅ front, `.app` et `.dmg` (rejoué par le story-runner) |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| suivre-les-resultats CA-1 | **partiel** | `e2e/toast.spec.ts:22-57` couvre le coin bas gauche, les 360 px et le graphe inchangé. Aucun test ne vérifie qu'un message long passe à la ligne en entier. Le CSS existe (`Toast.svelte:89-93`) mais rien ne le prouve. Voir problème 1. |
| CA-2 | couvert, preuve faible | `toast.spec.ts:47-52` lit seulement `pointer-events`. Voir problème 2. |
| CA-3 | couvert | `Toast.test.ts:36-88`. |
| CA-4 | couvert | `Toast.test.ts:90-98`. |
| CA-5, CA-7 | couvert | `Toast.test.ts:100-112`. |
| CA-6, CA-17 | couvert | `Toast.test.ts:114-134` et `toast.spec.ts:82-128`. |
| CA-8 | couvert | `Toast.test.ts:136-151`. |
| CA-9 | couvert | `Toast.test.ts:153-168`. |
| CA-10 | couvert | `Toast.test.ts:170-190`. |
| CA-11 | couvert | Changement de dépôt testé (`toast.spec.ts:60-80`) ; changement d'écran non testé. Voir problème 4. |
| CA-12 | couvert | `Toast.test.ts:192-207`. |
| CA-13 | couvert | `Toast.test.ts:209-246`. Voir problème 3. |
| CA-14 | couvert | `Toast.test.ts:220-244`. Voir problème 3. |
| CA-15 | couvert | `toast.spec.ts:130-156`. |
| CA-16 | couvert | `toast.spec.ts:158-169` ; seul émetteur : Fetch All. |
| choisir-l-apparence CA-22 | couvert | `Toast.test.ts:248-266` ; changement de thème sans test dédié (problème 5). |
| choisir-l-apparence CA-23 | couvert | `contrast.test.ts:139-145`. |
| synchroniser CA-3, CA-20 | couvert | `toast.spec.ts:22-57`, `82-128`, `e2e/git-errors.spec.ts`. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `e2e/toast.spec.ts`, `Toast.test.ts` | Aucun test « message long à la ligne, en entier, sans troncature » (CA-1). | Test (e2e de préférence) avec un message de plus de 360 px sans espace : texte entier, largeur 360 px, `scrollWidth` au plus `clientWidth`. |
| 2 | mineur | `toast.spec.ts:47-52` | CA-2 : aucun clic à travers la couche. | Cliquer sur un élément du contenu sous la couche et constater qu'il le reçoit. |
| 3 | mineur | `toast.spec.ts:115-128` | L'ordre de Tab est lu dans le DOM, Tab n'est jamais pressé ; retour du focus vérifié seulement en jsdom. | Presser Tab, puis constater en e2e le retour du focus après Échap. |
| 4 | mineur | `toast.spec.ts` | CA-11 : changement d'écran non testé. | Ouvrir `DiffView` avec un `Toast` affiché et vérifier qu'il reste. |
| 5 | mineur | `Toast.test.ts:248-266` | CA-22 : le test lit le source CSS, pas le rendu. | Basculer le thème et constater le changement de couleur calculée. |
| 6 | mineur | `ToastLayer.svelte:19`, `toasts.svelte.ts:27-30` | `windowActive` vaut `true` au départ ; fenêtre inactive au montage, la minuterie court. | Initialiser avec `document.hasFocus()` au montage. |

## Pour l'humain
- **pour information** : pas de captures ni de contrôle visuel des quatre palettes, de la pile et de « Dismiss all ». Un coup d'œil humain sur une capture est utile.
- **pour information** : le `.dmg` est vert au rejeu ; l'échec AppleEvent du passage précédent n'est pas reproduit.
