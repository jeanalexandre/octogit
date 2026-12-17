**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:rs -p octogit-git discard` | ✅ `crates/git/tests/discard.rs` : 6 passés, 0 échec. |
| `pnpm test:js src/lib/components/DiscardDialog.test.ts` | ✅ 7 passés |
| `pnpm test:js` sur `WorkingChangesFiles.test.ts`, `RefContextMenuFile.test.ts`, `App.busy.test.ts`, `ButtonIcons.test.ts` | ✅ 43 passés |
| `pnpm e2e e2e/discard.spec.ts` | ✅ 12 passés, 1500×900 et 1920×1080 |
| Captures Playwright jetables | ✅ 6 cas × 2 tailles : menu et dialogue |

`e2e/stage-lines.spec.ts` et `e2e/keyboard.spec.ts` non relancés (libellés, lus dans le diff).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| preparer-un-commit CA-25 | couvert | `DiscardDialog.test.ts` ; `RefContextMenuFile.test.ts` ; `e2e/discard.spec.ts` ; `e2e/stage-lines.spec.ts` |
| preparer-un-commit CA-26 | couvert | `DiscardDialog.test.ts` ; `e2e/discard.spec.ts` |
| preparer-un-commit CA-39 | couvert | `crates/git/tests/discard.rs` ; `e2e/discard.spec.ts` ; `RefContextMenuFile.test.ts` ; `WorkingChangesFiles.test.ts` |
| preparer-un-commit CA-42 | couvert | `discard.rs` ; `e2e/discard.spec.ts` |

Rouge probant des tests signalés : `WorkingChangesFiles.test.ts`, `e2e/discard.spec.ts`, `stage-lines.spec.ts` échoueraient avec l'ancien code ; `refuse_a_path_outside_the_repository` garde contre la suppression de `check_file` (pas un test de critère).

## Interface
Menus (Unstaged, Staged) et `DiscardDialog` (6 cas), 1500×900 et 1920×1080 : conformes à ux.md et à la maquette. Aucun écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `README.md:85` | Le saut de ligne entre la puce « Discard this file » et la puce « Stash, Pop, Apply, Drop » a disparu (`…en moins de 1 s.- **Stash, Pop…`). | Remettre un saut de ligne avant `- **Stash, Pop, Apply, Drop**`. |
| 2 | mineur | `crates/git/src/stage.rs:1`, `crates/git/tests/stage.rs:1`, `fixtures/stage.sh:2`, `README.md:132` | Commentaires et mentions qui parlent encore de « Discard changes ». | Aligner le libellé. `ProfileSettings` reste hors périmètre. |

## Pour l'humain
RAS.
