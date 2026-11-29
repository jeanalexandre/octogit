# Revue S-81 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `fetchScheduler.test.ts`, `App.busy.test.ts`, `FetchStatus.test.ts`, `History.test.ts` | ✅ 154 tests |
| `pnpm e2e e2e/offline.spec.ts` | ✅ 5 tests |
| `e2e/git-errors.spec.ts`, `e2e/fetch.spec.ts`, tests Rust | non relancés (repris de `dev`) |
| Captures d'interface (point 7) | non faites à ce passage |
| Preuve par mutation | non exécutée : mon constat sur le CA-47 vient de la lecture du code |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-5 | couvert | `FetchStatus.test.ts` (« offline » seul) ; `e2e/offline.spec.ts` (indicateur, Toast, Details, graphe, branches, arbre et config inchangés) ; `App.busy.test.ts` |
| explorer-l-historique CA-43 | couvert | `e2e/offline.spec.ts` (mode `denied`, « Fetch failed: git@github.com: Permission denied (publickey). », Details, rien ne change) ; test Rust `network_robustness.rs` |
| explorer-l-historique CA-44 | partiel | Le détail d'un commit (`History.test.ts`) et `refreshRepository` (`App.busy.test.ts`) sont testés. Le diff d'un commit en échec (`src/App.svelte:359-370`) n'a aucun test. Voir problème 2. |
| explorer-l-historique CA-45 | couvert | `e2e/offline.spec.ts` : Toast encore là après 12 s, fermé par son bouton ; aucune ligne `alert` hors Toast ; `History.test.ts` (`queryByRole("alert")` nul) |
| explorer-l-historique CA-46 | couvert | `fetchScheduler.test.ts` (reprise en moins d'une minute) ; e2e retour du réseau ; e2e Fetch manuel réussi qui lève « offline » |
| explorer-l-historique CA-47 | partiel | Voir problème 1. |

## Interface
Aucune capture n'a été prise à ce passage. Les e2e vérifient le texte de `FetchStatus`, le Toast, « Details » et l'absence de ligne d'erreur. Les captures (trois tailles, quatre combinaisons de thème) seront à prendre au passage 2.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/App.svelte:452-466`, `src/App.busy.test.ts:158-170`, `src/lib/fetchScheduler.test.ts:345-369` | Aucun test ne prouve que `App` réarme l'émission après un fetch réussi (`fetchFailureGate.succeeded()` au fetch automatique et à `fetchAll`). Le test « CA-47 : après un Fetch All réussi émet de nouveau » de `App.busy.test.ts` ne vérifie que « Fetched all remotes. » : le titre promet plus que l'assertion. Le test de `fetchScheduler.test.ts` refait la logique dans un `run` local, hors du câblage de `App`. Supprimer l'un des deux `succeeded()` laisse toute la suite verte. | Un test sur `App` : échec (1 Toast), fetch réussi (automatique, puis Fetch All), nouvel échec (un second Toast). Idem pour « un seul Toast tant qu'aucun fetch n'a réussi » : deux échecs automatiques de suite dans `App` donnent un seul Toast. |
| 2 | bloquant | `src/App.svelte:363-370` | Le diff d'un commit en échec émet un Toast, ferme la vue (`diff = null`) puis relance l'erreur (`throw result.error`). Cette branche n'est couverte ni par Vitest ni par e2e, alors que la fiche l'exige (« `getCommitDetail`, `commitFileDiff` ou `openRepository` »). Le risque est un second affichage d'erreur dans `DiffView` avant sa fermeture. | Un test où `commitFileDiff` échoue : Toast d'erreur avec Details, graphe gardé, aucune ligne d'erreur dans la vue ou le panneau. Si la vue qui se ferme n'est pas voulue, garder la vue précédente. |
| 3 | mineur | `README.md:23` | Le diff colle deux puces : « …le graphe reste consultable.- La `Toolbar` de `History` a deux lignes… ». La puce `Toolbar` (S-78) est fusionnée à la fin de la puce `FetchStatus` : le saut de ligne a disparu. | Remettre le saut de ligne entre les deux puces. |
| 4 | mineur | `src/lib/fetchScheduler.ts` | Le test `createFetchFailureGate` « CA-47 : un succès manuel ou un autre dépôt réarme » ne teste que la garde isolée. | Couvert par le problème 1. |

## Pour l'humain
- **pour information** : le test « CA-47 » de `App.busy.test.ts` vide `toastState.items` à la main (`splice`) pour simuler la fermeture. Il ne passe pas par le bouton de fermeture du composant.
