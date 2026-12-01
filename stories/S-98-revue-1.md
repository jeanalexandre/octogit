## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm e2e e2e/amend-detail.spec.ts -g "CA-52\|CA-35"` | ✅ 4 passés (2 tailles × CA-52 et CA-35) |
| `pnpm e2e e2e/commit.spec.ts -g CA-35` | ✅ 3 passés (le nouveau CA-35 aux 2 tailles, plus l'ancien test CA-35 homonyme) |
| Contre-épreuve par lecture du code (sans mutation) | ✅ voir « Critères d'acceptation » |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-52 | couvert | `e2e/amend-detail.spec.ts` « CA-52 » : zone ≤ 160 px et `scrollHeight` > `clientHeight` avec 20 lignes. En-tête et `.meta` gardent le même `boundingBox` après défilement, et `scrollTop` de `.detail` reste à 0. Avec 3 lignes, la zone n'a pas de défilement. Vitest : `CommitDetail.test.ts`, style `max-height: 160px; overflow-y: auto`. |
| preparer-un-commit CA-35, `WorkingChanges` | couvert | `e2e/commit.spec.ts` : hauteur de texte 60 px à 3 lignes, 160 px à 8 puis à 20 lignes. Valeur intacte à 20 lignes, champ défilable. Le `boundingBox` de Commit à 20 lignes est identique à celui à 8 lignes, et il est visible. `scrollTop` du panneau est à 0, et le git log contient les 20 lignes. Vitest : `WorkingChanges.test.ts`. |
| preparer-un-commit CA-35, `CommitDetail` du dernier commit | couvert | `e2e/amend-detail.spec.ts` « CA-35 » : champ à 160 px avec défilement interne. Le bouton « Amend <sha> » et la ligne d'identité sont dans le viewport, identité sous le bouton. Après l'amend, `%B` vaut résumé + les 20 lignes. |

**Jugement sur les tests sans rouge constaté.** Chacun échouerait sur le code d'avant : `rows=4`, `resize: vertical` et `.body` sans plafond. Hauteur de 60 px à 3 lignes, 160 px à 20 lignes, `scrollHeight` > `clientHeight` sur `.body`, positions identiques de Commit : aucune de ces mesures n'était vraie avant. Aucun ne dépend de l'état de l'environnement : les commits sont fabriqués dans le test. Ils prouvent leur critère.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `CommitDetail` lecture 20 et 3 lignes · 1500×900 et 1280×720 | conforme (mesuré par e2e) | — |
| `WorkingChanges` 3, 8 et 20 lignes · 1500×900 et 1280×720 | conforme (mesuré par e2e) | — |
| `CommitDetail` dernier commit, 20 lignes · 1500×900 et 1280×720 | conforme (mesuré par e2e) | — |

Je n'ai pas pris de capture. Les trois états sont mesurés par les e2e aux deux tailles : hauteurs, positions et débordement. Le diff n'ajoute aucune couleur (donc rien de propre aux thèmes sombre et clair). Le texte reste à 13 px, supérieur au minimum de 12 px. Le focus des champs est inchangé.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/descriptionBox.ts:12-24` | `fitDescription` recalcule la hauteur seulement quand le texte change. Si la largeur du panneau change sans que le texte change (redimensionnement du volet), le retour à la ligne varie et la hauteur peut rester fausse. | Optionnel : un `ResizeObserver` sur le champ. |

## Pour l'humain
RAS
