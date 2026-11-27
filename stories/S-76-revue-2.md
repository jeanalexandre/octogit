# Revue S-76 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-git --test rename` (2 fois) | ✅ 11/11, puis 11/11 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/lib/components/CommitDetail.test.ts src/lib/components/WorkingChanges.test.ts src/lib/screens/DiffView.test.ts src/lib/screens/DiffViewWorking.test.ts` | ✅ 86/86 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/diff-view.spec.ts e2e/working-changes.spec.ts` | ✅ 19/19 |
| Mutant 1 (copie hors dépôt) : `reset_hard_loss` ne découpe plus un `Renamed` | ❌ attendu : `preparer_un_commit_ca_3_reset_hard_loss_…` échoue |
| Mutant 2 (copie) : refus de `move_lines` pour un renommage indexé retiré | ❌ attendu : `preparer_un_commit_ca_31_unstage_lines_…` échoue |
| Captures Playwright (script jetable, `pnpm dev:web` arrêté ensuite) | ✅ 8 états × 3 tailles, aucun débordement |

Jugement des tests sans rouge probant : les deux tests transmis (`reset_hard_loss_lists_a_staged_rename…` et `unstage_lines_on_a_renamed_file_is_refused…`) prouvent leur critère : chacun échoue sous son mutant.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-24 | couvert | `crates/git/tests/rename.rs:66`, `:81` ; `CommitDetail.test.ts:187` ; `e2e/diff-view.spec.ts:103` |
| explorer-l-historique CA-42 | couvert | `crates/git/tests/rename.rs:91`, `:105`, `:114` ; `DiffView.test.ts:124` ; `e2e/diff-view.spec.ts:103` |
| preparer-un-commit CA-3 | couvert | `crates/git/tests/rename.rs:122`, `:160`, `:195` ; `WorkingChanges.test.ts:131` ; `e2e/working-changes.spec.ts:80` |
| preparer-un-commit CA-31 | couvert | `crates/git/tests/rename.rs:143`, `:152`, `:174` ; `DiffViewWorking.test.ts:105` ; `e2e/working-changes.spec.ts:80` |

## Interface
Tous les états conformes à `ux.md` et à la maquette aux trois tailles (1500×900, 1920×1080, 1280×720). Aucun écart.

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | `crates/git/src/reset.rs:112-134`, test `crates/git/tests/rename.rs:160` |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src-tauri/src/detail.rs:27` ; `src/lib/bindings.ts` | Le mineur 3 du passage 1 n'est pas réglé. `#[specta(optional)]` ajouté, mais `bindings.ts` scinde toujours `FileChangeView`, `WorkingTreeView`, `CommitDetailView`, `ResetLossView` et `WorkingTreeChanged` en `_Serialize` / `_Deserialize` (variantes identiques, `oldPath?: string \| null`). Le type rendu de 8 commandes et de l'événement `working-tree-changed` change. | Trouver un réglage du champ qui garde ces types en un seul bloc, par exemple `#[serde(default, skip_serializing_if = "Option::is_none")]` en plus de `#[specta(optional)]`, relancer `pnpm gen:bindings`. |

## Pour l'humain
- RAS
