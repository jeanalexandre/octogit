# Revue 2 : S-100

**Verdict : validé** (aucun problème)

## Vérifications exécutées
- Commandes de qualité reprises de `dev` (passage 3) ; `tokens.test.ts` ignoré (écart préexistant, S-99).
- `pnpm test:js src/lib/contextMenu.test.ts` : 20 tests verts.

## Critères d'acceptation
- CA-53 menu natif supprimé partout : couvert (`src/lib/contextMenu.ts:36-40`).
- CA-53 menus prévus conservés : couvert (vrai `RefLabel`, menu prévu déjà ouvert, propagation non bloquée).
- CA-53 menu d'édition dans les champs : déclenchement couvert ; menu natif en vérification manuelle.

## Suivi de la revue 1
- Mineur 1 (test avec un vrai composant) : levé (`src/lib/contextMenu.test.ts:88-112`).
- Mineur 2 (`readonly`, `disabled`) : levé (`src/lib/contextMenu.ts:22,25`).

## Tests sans rouge probant (vrai `RefLabel`)
- Saisie en ligne : prouve son critère.
- Menu prévu : prouve la propagation jusqu'au composant ; la garde `handled` est couverte par le test « menu prévu déjà ouvert ». Non bloquant.

## Problèmes
Aucun.

## Pour l'humain
- à décider : vérification manuelle de CA-53 dans `pnpm tauri dev`, à consigner au Journal (Reload/Inspect absents, menu à quatre entrées dans les champs, menus prévus inchangés, popup natif ; permission de `capabilities/default.json` non confirmée hors runtime).
