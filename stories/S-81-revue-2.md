# Revue S-81 : passage 2

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js src/App.busy.test.ts` sur une copie hors dépôt (`/private/tmp/claude/mut`), avec `createFetchFailureGate().failed()` qui renvoie toujours `true` et `succeeded` / `reset` vides | 22 tests verts sur 23. Seul « fermé, aucun autre Toast… » échoue. Le test « deux échecs automatiques de suite donnent un seul Toast » reste vert. |
| Tests ajoutés, sur le code réel | non relancés : la copie reprend `src/` tel quel et le seul test rouge est celui qu'attend la mutation |
| Captures d'interface (point 7) | non faites : l'adresse ne répond pas et `pnpm dev:web` exige un build du pont Rust et des fixtures. Les e2e de `dev` couvrent les états ; les tailles d'écran et les quatre combinaisons de thème ne sont pas vues. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-5 | couvert | `FetchStatus.test.ts`, `App.busy.test.ts` (« offline » seul, Toast, Details), `e2e/offline.spec.ts` |
| explorer-l-historique CA-43 | couvert | `App.busy.test.ts`, `e2e/offline.spec.ts` (mode `denied`), `network_robustness.rs` |
| explorer-l-historique CA-44 | couvert | `App.busy.test.ts:285` (refs) et `:303` (`commitFileDiff`) ; `History.test.ts:391` (détail) |
| explorer-l-historique CA-45 | couvert | e2e : Toast encore là à 12 s, fermé par son bouton ; aucune ligne `alert` ; `History.test.ts` |
| explorer-l-historique CA-46 | couvert | `fetchScheduler.test.ts`, e2e `offline.spec.ts` |
| explorer-l-historique CA-47 | partiel | Le test « fermé, aucun autre… puis réarmé après un succès automatique » échoue sous mutation, donc il prouve la fermeture et le réarmement. Le Toast encore ouvert pendant plusieurs échecs n'est pas prouvé : problème 1. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · « offline » seul, Toast d'erreur, Details, lecture en échec · 1500×900, 1920×1080, 1280×720 | non vérifié visuellement ; texte, rôles et absence de ligne d'erreur vérifiés par les e2e et Vitest | — |
| `FetchStatus` « offline » · Neon / Kraken × sombre / clair | non vérifié (aucune capture) | — |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (réarmement CA-47 non testé sur `App`) | levé en partie, maintenu pour « un seul Toast » | Réarmement après un succès automatique : le test de `App.busy.test.ts` échoue sous mutation. Le test « deux échecs de suite = un seul Toast » reste vert avec une garde cassée : voir problème 1. |
| 2 (diff en échec CA-44 non testé) | levé | `App.busy.test.ts:303` : Toast avec Details, graphe gardé, aucune ligne d'erreur. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/App.busy.test.ts`, test « CA-47 : deux échecs automatiques de suite donnent un seul Toast » (`autoFetch("fail")`, `expect(errorToasts()).toHaveLength(1)`) | Test sans rouge probant. `emit` fusionne les Toasts identiques (`src/lib/toasts.svelte.ts:36-40`, `count += 1`) et `autoFetch` émet toujours le même texte « Fetch failed: boom. ». Sans garde (`failed()` toujours `true`), la liste garde 1 élément et le test passe : mutation constatée, 22 tests verts sur 23. Le test ne prouve donc pas qu'un seul Toast est émis. | Ajouter l'assertion `expect(toastState.items[0].count).toBe(1)` après les échecs suivants (aucune émission, donc pas de « ×n »). Constater qu'elle échoue avec la garde cassée. |
| 2 | mineur | `README.md:101` | La puce `FetchStatus` du README est très longue. Les ajouts sont exacts mais la puce mélange cinq sujets (âge, offline, Toast, lecture, définition de la coupure). | Si l'humain le souhaite, scinder en puces. Sans effet sur le verdict. |

## Pour l'humain
- **pour information** : les captures d'interface (trois tailles, quatre combinaisons de thème pour « offline ») n'ont pas été prises à ce passage non plus. Elles demandent le pont Rust et des fixtures que `reviewer` ne démarre pas facilement. Le rendu visuel n'est donc vérifié que par le code et les e2e.
