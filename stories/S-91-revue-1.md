# Revue S-91 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
- `pnpm test:js` (6 fichiers, 109 tests) : vert.
- `pnpm e2e e2e/identity-gestures.spec.ts` : 7/7.
- `pnpm e2e e2e/cherry-pick.spec.ts e2e/branch-remote-delete.spec.ts e2e/operation-guard.spec.ts` : 1er lancement, 1 échec sur 30 (`cherry-pick.spec.ts:211`) ; 2e lancement 30/30.
- `cherry-pick.spec.ts -g "identité non conforme"` seul puis `--repeat-each 6` : vert. Le test a échoué 1 fois sur 10 au total (`Fix repository identity` introuvable, ligne 252, timeout 30 s).

## Critères d'acceptation
Tests sans rouge constaté, jugés un par un : chacun échouerait si son critère n'était pas tenu.
- proteger-l-identite CA-16 : couvert, sous réserve du problème 1.
- proteger-l-identite CA-19 (Delete from origin) : couvert.
- gerer-les-branches CA-19 : couvert.
- integrer-une-branche CA-19 : couvert.
- revenir-en-arriere CA-18 : couvert, sous réserve du problème 1.
- nettoyer-une-branche CA-19 : couvert.

## Interface
Pas de captures prises. Aucune couleur, aucun style ni composant ajouté. Aucun écart à `ux.md` relevé.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `e2e/cherry-pick.spec.ts:211-260` (échec ligne 252) | Test ajouté par la story, instable : 1 échec sur 10. Enchaîne deux clics droits, un Entrée clavier, des modifications non commitées, sans attente de l'état stable (état « identité non conforme » affiché, `Toast` du geste clavier fermé) avant de chercher le bouton. | Rendre le test déterministe : attendre l'état stable avant `fix.click()`, ou scinder en deux (refus d'identité ; retour du refus ordinaire après correction). Prouver avec `--repeat-each` sur ce test. |
| 2 | mineur | `src/App.svelte:1923` | Commentaire de `deleteRemoteBlocked` réécrit pour « Push tag et Delete tag », mais le nom de la constante est devenu trompeur. | Renommer (par exemple `pushTagBlocked`) ou assumer. |

## Pour l'humain
RAS
