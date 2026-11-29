# Revue S-81 : passage 3

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 3 |
| `pnpm test:js src/App.busy.test.ts` (dépôt) | ✅ 23/23 |
| Même fichier de test sur la copie hors dépôt `/private/tmp/claude/mut`, avec `createFetchFailureGate().failed()` qui renvoie toujours `true` et `succeeded` / `reset` vides | ❌ 2 tests rouges, comme attendu. Le test « deux échecs automatiques de suite donnent un seul Toast » échoue : `AssertionError: expected 4 to be 1` à `src/App.busy.test.ts:246`. Le test « fermé, aucun autre Toast… » échoue aussi, comme au passage 2. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-5 | couvert | `FetchStatus.test.ts`, `App.busy.test.ts`, `e2e/offline.spec.ts` |
| explorer-l-historique CA-43 | couvert | `App.busy.test.ts`, `e2e/offline.spec.ts`, `network_robustness.rs` |
| explorer-l-historique CA-44 | couvert | `App.busy.test.ts` (refs et `commitFileDiff`), `History.test.ts` |
| explorer-l-historique CA-45 | couvert | e2e (Toast encore là à 12 s, fermé par son bouton), `History.test.ts` |
| explorer-l-historique CA-46 | couvert | `fetchScheduler.test.ts`, `e2e/offline.spec.ts` |
| explorer-l-historique CA-47 | couvert | `App.busy.test.ts:246` : `items[0].count` vaut 1, donc aucune émission en double. Il est rouge sous mutation. Fermeture et réarmement : tests déjà rouges sous mutation au passage 2. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` et `FetchStatus` « offline » · tailles et thèmes listés | non vérifié visuellement (pont Rust et fixtures indisponibles, captures non redemandées). Texte, rôles et absence de ligne d'erreur vérifiés par les e2e et Vitest. | — |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (test « un seul Toast » sans rouge) | levé | L'assertion `count` est ajoutée à `src/App.busy.test.ts:246`. Elle échoue sous mutation (`expected 4 to be 1`) et passe sur le code réel (23/23). |
| 2 (mineur, puce README longue) | levé | `README.md` : la puce `FetchStatus` est scindée en puces distinctes, au contenu inchangé. |

## Problèmes
Aucun.

## Pour l'humain
- **pour information** : les captures d'interface (tailles d'écran, quatre combinaisons de thème pour « offline ») n'ont été prises à aucun des trois passages. Le rendu visuel n'est vérifié que par le code et les e2e.
