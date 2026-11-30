# Revue S-87 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js` sur `App.busy.test.ts`, `ConflictResolver.test.ts`, `WorkingChanges.test.ts`, `OperationBanner.test.ts` | ✅ 110 tests passent |
| `pnpm e2e e2e/git-errors.spec.ts -g "resoudre-les-conflits"` (Mark as resolved refusé, Continue refusé) | ✅ 2 tests passent |
| Captures d'écran Playwright | non prises |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| resoudre-les-conflits CA-7 | couvert | `OperationBanner.test.ts` ; e2e `conflict-resolver.spec.ts` (revue 1, inchangé). |
| resoudre-les-conflits CA-12 | couvert | e2e `git-errors.spec.ts` « CA-12, CA-23 » : Toast avec Details, encore là après 12 s via `page.clock`, fermé par son bouton, bandeau gardé, aucune alerte, aucun Toast avant l'échec. |
| resoudre-les-conflits CA-16 | couvert | e2e `operation-guard.spec.ts` (revue 1). |
| resoudre-les-conflits CA-17 | couvert | `ConflictResolver.test.ts` : Done `aria-disabled`, infobulle, singulier, clic sans effet. |
| resoudre-les-conflits CA-21 | couvert | `WorkingChanges.test.ts:70-90` : Amend non `disabled`, `aria-disabled`, infobulle, clic sans effet, y compris avec `canAmend: false`. |
| resoudre-les-conflits CA-22 | couvert | Abort et Done : `App.busy.test.ts` (Toast d'erreur avec `details`, aucune alerte, bandeau gardé). Mark as resolved, Keep theirs, Delete : `ConflictResolver.test.ts`. Mark as resolved : e2e avec Toast encore là après 12 s et fermé par son bouton. |
| resoudre-les-conflits CA-23 | couvert | « a success emits no Toast » dans `ConflictResolver.test.ts`, et `toasts(page)` à 0 avant l'échec dans l'e2e de Continue. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `ConflictResolver` et `OperationBanner`, `Toast` d'erreur, `History` pendant un merge · 1500×900, 1920×1080, 1280×720 | conforme d'après les tests et e2e ; pas de capture | — |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | Abort et Done en échec : deux tests dans `App.busy.test.ts`. Delete en échec : test propre. Durée de 12 s et fermeture par le bouton : e2e Mark as resolved. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/WorkingChanges.svelte` (case Amend) | Sans merge et sans commit amendable, Amend reste focalisable (`aria-disabled`, plus `disabled`) et sans infobulle. Conséquence du mineur 2 de la revue 1, que l'humain a demandé de traiter. | Rien à faire. Le test « Amend is inactive without commit to amend » vérifie que le clic ne coche pas. |

## Pour l'humain
- **pour information** : pas de captures (Neon et Kraken, sombre et clair, trois tailles). Les tests et e2e vérifient les infobulles, les Toasts et l'absence d'alerte, pas le rendu visuel, notamment l'atténuation de la case Amend.
