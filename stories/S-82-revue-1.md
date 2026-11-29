# Revue S-82 : passage 1

## Verdict
**validé**

## Vérifications exécutées
- Commandes de qualité de la fiche : reprises de `dev`, passage 1.
- `pnpm test:js` sur `WorkingChanges`, `CommitDetail`, `StashButtons`, `DropStashDialog`, `History`, `halo`, `App.busy` (7 fichiers, 232 tests) : OK.
- `pnpm e2e` `commit`, `amend-detail`, `stash` (27 tests) : OK.
- `pnpm e2e` `conflict-resolver`, `working-changes`, `refs`, `toolbar` (77 tests) : OK.
- Captures de `WorkingChanges` avec `Commit` focalisé à 1280×720, 1500×900 et 1920×1080 : géométrie relevée (images non ouvertes).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| preparer-un-commit CA-22 (Summary, « No staged changes », merge) | couvert | `WorkingChanges.test.ts` ; `ReasonTip.svelte` ; `WorkingChanges.svelte:132` ; e2e `commit.spec.ts`, `conflict-resolver.spec.ts` |
| preparer-un-commit CA-27 | couvert | `CommitDetail.test.ts` ; `CommitDetail.svelte:173` ; e2e `amend-detail.spec.ts` |
| preparer-un-commit CA-33 | couvert | `App.busy.test.ts` ; `App.svelte:413-425,530-552,1348-1375,1517-1525` ; e2e `commit.spec.ts`, `stash.spec.ts` |

Tests transmis sans rouge probant : `WorkingChanges.test.ts` « CA-33 : commit refusé », les 5 tests CA-33 de `App.busy.test.ts` et les e2e `commit`, `amend-detail`, `stash`, `conflict-resolver` prouvent chacun leur critère (l'ancien code n'avait ni le `Toast` ni l'infobulle, et posait une ligne `role="alert"`).

Pas de e2e pour Apply, Drop, Discard ni l'amend de `CommitDetail` en refus : la fiche n'en exige pas, couverts en Vitest.

## Interface
Conforme à `ux.md` et à la maquette aux 3 tailles (infobulle 122×23 px au-dessus du bouton, sans chevauchement, dans le panneau). Les quatre combinaisons Neon / Kraken × sombre / clair n'ont pas été vérifiées visuellement (tokens existants uniquement).

## Problèmes
Aucun bloquant ni mineur. Périmètre respecté (pas de `bindings.ts`, Rust, dépendance, `ux.md`, `stack.md`). Identité laissée à S-90.

## Pour l'humain
- pour information : coup d'œil humain sur Neon / Kraken en clair pour l'infobulle et le `Toast` avant clôture.
