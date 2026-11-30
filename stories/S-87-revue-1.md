# Revue S-87 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `ConflictResolver.test.ts`, `OperationBanner.test.ts`, `WorkingChanges.test.ts`, `StashButtons.test.ts`, `OperationBlocked.test.ts` | ✅ 102 tests passent |
| `pnpm e2e` sur `conflict-resolver`, `git-errors`, `operation-guard` | ✅ 68 tests passent (1,5 min) |
| Captures d'écran Playwright | non faites : les tailles listées sont couvertes par les boucles e2e, mais je n'ai ni capturé ni comparé aux maquettes |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| resoudre-les-conflits CA-7 | couvert | `OperationBanner.test.ts` ; e2e `conflict-resolver.spec.ts:177-193` (infobulle « 2 files » puis « 1 file », texte du bouton inchangé, aucun Toast). `OperationBanner.svelte` : `aria-disabled` et `ReasonTip`. |
| resoudre-les-conflits CA-12 | couvert | e2e `git-errors.spec.ts:428-478` (Toast avec Details, encore là après 12 s, fermé par son bouton, bandeau gardé, aucune alerte dans le bandeau ni l'écran, `MERGE_HEAD` inchangé). Vérifié depuis `OperationBanner` seulement. |
| resoudre-les-conflits CA-16 | couvert | e2e `operation-guard.spec.ts` (Stash et Pop : infobulle au survol et au focus, clic sans effet). `StashButtons.svelte` avait déjà la forme commune, donc pas de diff. |
| resoudre-les-conflits CA-17 | couvert | `ConflictResolver.test.ts` (Done : `aria-disabled`, infobulle, singulier, clic sans effet) ; e2e `conflict-resolver.spec.ts:764-771`. |
| resoudre-les-conflits CA-21 | couvert | `WorkingChanges.test.ts:70-80` : `aria-disabled` sur Amend, infobulle, clic sans effet. Ce test échouerait sur l'ancien code (`disabled`), donc il prouve bien le critère. e2e `conflict-resolver.spec.ts:338-344`. |
| resoudre-les-conflits CA-22 | **partiel** | Mark as resolved et Keep theirs sont testés (`ConflictResolver.test.ts:296-340`). Abort et Done en échec n'ont aucun test, ni Vitest ni e2e. Delete en échec n'a pas de test propre. Rien ne vérifie non plus qu'un Toast d'erreur d'un de ces gestes dure 12 s. |
| resoudre-les-conflits CA-23 | couvert | Pas de Toast au succès : test « a success emits no Toast » (`ConflictResolver.test.ts:333-340`) ; e2e `git-errors.spec.ts:446` et `conflict-resolver.spec.ts:192`. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `ConflictResolver` et `OperationBanner` · Continue et Done atténués avec infobulle · 1500×900, 1920×1080, 1280×720 | conforme d'après les e2e en boucle sur les tailles ; pas de capture | — |
| Continue refusé · `Toast` · mêmes tailles | conforme d'après l'e2e ; pas de capture | — |
| `History` pendant un merge · Commit, Amend, Stash et Pop atténués avec infobulle · mêmes tailles | conforme d'après les e2e ; pas de capture | — |
| Neon et Kraken, sombre et clair | non vérifié visuellement | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/App.svelte:173-186` (`endOperation`, branche d'échec) ; absence de test | Abort et Done en échec émettent désormais un Toast d'erreur, mais aucun test ne l'exerce. `App.busy.test.ts` n'a pas changé. Aucun e2e ne force l'échec d'Abort ou de Done. CA-22 est donc partiel. | Au moins un test par geste (Abort, Done) : Toast d'erreur avec Details, aucune alerte dans le bandeau ni l'écran, bandeau toujours affiché. Ajouter le test Delete en échec et un e2e de durée de 12 s (ou fermeture au bouton) pour un geste de `ConflictResolver`. |
| 2 | mineur | `src/lib/components/WorkingChanges.svelte:~183-195` | Amend garde `disabled={!canAmend}` en plus de `aria-disabled={merging}`. Pendant un merge sans commit amendable, le checkbox reste `disabled` : pas de focus clavier, donc pas d'infobulle au focus. | `disabled` retiré. Garder seulement `aria-disabled={merging || !canAmend}` et bloquer le clic. |
| 3 | mineur | `src/App.svelte:178-184` | Le Toast de Continue est un seul texte : « Continue failed. Repository left as is. Resolve, then Continue again. ». La spec décrit deux phrases. | Si `Toast` le permet, séparer les deux phrases. Sinon, laisser tel quel. |

## Pour l'humain
- **pour information** : je n'ai pas pris les captures demandées (Neon et Kraken, sombre et clair, trois tailles). Les e2e vérifient les infobulles à chaque taille, mais pas le rendu visuel, notamment l'atténuation de Amend pendant un merge.
