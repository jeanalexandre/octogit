# Revue 1 : S-100

**Verdict : validé** (deux mineurs, une vérification manuelle à faire par l'humain)

## Vérifications exécutées
- Commandes de qualité reprises de `dev` (passage 2) ; `tokens.test.ts` ignoré (écart préexistant, S-99).
- `pnpm test:js src/lib/contextMenu.test.ts` : 15 tests verts.
- Lecture des sites de menus prévus (`CommitGraph.svelte`, `RefLabel.svelte`, `App.svelte`, `BranchSidebar.svelte`) : conforme.

## Critères d'acceptation
- CA-53 menu natif supprimé, menus prévus conservés : couvert (`src/lib/contextMenu.ts:35-39`, `src/lib/contextMenu.test.ts`).
- CA-53 menu d'édition à quatre entrées dans les champs : déclenchement couvert par Vitest ; menu natif en vérification manuelle (exception `stack.md`).
- `src/lib/contextMenu.test.ts` : discriminant malgré un rouge constaté non probant (import manquant).

## Problèmes
1. mineur, `src/lib/contextMenu.test.ts` : aucun test n'exerce un vrai composant avec l'écouteur racine ; le cas « menu prévu » est simulé par un `preventDefault` manuel. Optionnel : test d'intégration.
2. mineur, `src/lib/contextMenu.ts:19` : `input` `readonly` ou `disabled` ouvre quand même le menu d'édition (Paste). Optionnel : ignorer ou désactiver ces champs.

## Pour l'humain
- à décider : vérification manuelle de CA-53 dans `pnpm tauri dev`, à consigner au Journal (aucun Reload/Inspect ; menu à quatre entrées dans `SearchBox`, Summary, Description, saisie en ligne, `CloneDialog`, `ProfileSettings`, Cut/Copy grisés sans sélection ; menus prévus inchangés). Permission de `capabilities/default.json` non confirmée hors runtime.
- pour information : `pnpm e2e` complet à lancer avant le commit ; no-op `open_edit_menu` dans `src/web-bridge.ts`.
