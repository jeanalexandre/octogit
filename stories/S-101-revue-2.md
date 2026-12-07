**Revue S-101 : passage 2**

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 (hors `format:check` sur `notes-production.md`, préexistant) |
| `pnpm test:rs -p octogit-git --lib explorer_l_historique_ca_` | ✅ 22 réussis (dont les 2 nouveaux tests CA-39) |
| `pnpm test:rs -p octogit-git --lib performance_layout` | ✅ 1 réussi (0,02 s) |
| `pnpm test:js src/lib/components/CommitGraph.test.ts src/lib/screens/History.test.ts` | ✅ 158 réussis |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 16 réussis |
| Contre-épreuve hors dépôt : ancienne précédence dans `graph.rs` | ❌ les 2 tests Rust ajoutés échouent (`lib.rs:831`, `lib.rs:849`) : ils prouvent le critère |
| Captures Playwright jetables, `wip-lane-above` et `branches`, 3 tailles | ✅ conformes |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-39 | couvert | `crates/git/src/lib.rs:820` et `:837` (`assert_lane_empty_above`, `:809`), rouges sous la mutation ; `e2e/wip-node.spec.ts:169` (fixture `wip-lane-above.sh`) ; autres tests CA-39 toujours verts |
| explorer-l-historique CA-54 | couvert | `lib.rs:860`, e2e largeur et séparateur, `CommitGraph.test.ts` : inchangés et verts |
| Performance (`stack.md`) | couvert | `lib.rs:875` : vraies branches et merges, `lane > 0`, 0,02 s pour 10 000 commits |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · `wip-lane-above`, WIP · 3 tailles | conforme | — |
| History · `branches`, HEAD `feature/profiles`, WIP · 3 tailles | conforme (croisement avec l'arête du merge accepté) | — |
| Autres états de la revue 1 | conformes | — |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (bloquant) | levé | `graph.rs:108-121`, 2 tests Rust et e2e présents, contre-épreuve rouge, fixture notée au README (l. 98) |
| 2 (mineur) | levé | `lib.rs:875-909` |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun | — |

## Pour l'humain
- **pour information** : le graphe est recalculé par une commande à part, `get_graph`. Sa durée inclut la relecture des commits et des refs, mesurée par aucun test. Le budget de 1 s après un changement de l'arbre n'est donc prouvé que pour `layout`.
