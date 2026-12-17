# Revue S-107 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm e2e e2e/discard-all.spec.ts` | ✅ 14 tests, aux deux tailles (1500×900 et 1920×1080) |
| `pnpm test:js src/lib/discardCount.test.ts` | ✅ 5 tests |

- **Rouge** : constaté par `dev` sur les deux tests ajoutés au passage 2.
- **Captures** : pas de nouvelle capture. L'e2e de CA-36 mesure la boîte de l'infobulle, au survol puis au focus, à chaque taille.
- **Avertissement Svelte** : `derived_inert` apparaît de nouveau pendant l'e2e, sur les deux scénarios de conflit. Déjà dans la revue 1.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| preparer-un-commit CA-33 | couvert | `src/App.busy.test.ts` ; `e2e/discard-all.spec.ts` |
| CA-36 | couvert | e2e (`e2e/discard-all.spec.ts:74-79`) ; `WorkingChanges.test.ts` |
| CA-37 | couvert | `src/lib/discardCount.test.ts` ; `DiscardDialog.test.ts` ; e2e |
| CA-38 | couvert | `crates/git/tests/discard_all.rs` ; e2e |
| CA-40 | couvert | e2e (merge en conflit, conflit de Pop) ; `WorkingChanges.test.ts` ; `RefContextMenuFile.test.ts` |
| CA-41 | couvert | `e2e/identity-gestures.spec.ts` |
| resoudre-les-conflits CA-16 | couvert | mêmes e2e que CA-40 |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (infobulle tronquée) | levé | `ReasonTip` prop `align="end"`, seul « Discard all » l'utilise ; e2e CA-36 assert la position aux deux tailles. |
| 2 (« undefined files ») | levé | décompte figé à l'ouverture ; `discardSentence` renvoie « Nothing will be lost. » si total nul (`discardCount.ts:36`), testé. |

## Problèmes
Aucun problème nouveau.

## Pour l'humain
- **pour information** : avertissement Svelte `derived_inert` dans les deux e2e de conflit de `discard-all.spec.ts`. Origine non établie. Aucun test n'échoue dessus.
