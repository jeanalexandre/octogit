# Revue S-84 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/RefContextMenuOperation.test.ts` | ✅ 13/13 |
| `pnpm e2e` sur `integrate`, `dirty-refusal`, `git-errors`, `operation-guard` et `integrate-menu` | ✅ 58/58, un seul worker, aucun échec |
| Captures Playwright de l'interface | non faites (voir « Interface ») |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| integrer-une-branche CA-11 | couvert | `src/App.svelte:1274` : `emit({ variant: "simple", text })` quand le texte est « Already up to date. ». `e2e/integrate.spec.ts` (`expectUpToDateToast`, merge et rebase, 3 tailles) vérifie le `Toast` unique, l'absence de « Details », le bouton de fermeture, la disparition après `fastForward(12_000)` et l'absence de `main.history p.error`. Il compare aussi branches et `status` avant et après. `e2e/integrate-menu.spec.ts` couvre le rebase depuis la branche courante. |
| integrer-une-branche CA-12 | couvert | `e2e/dirty-refusal.spec.ts` (merge et rebase) : « Commit or stash your changes before merging. » / « …rebasing. », pas de « Details », aucune ligne `p.error` ni `alert`, toujours là après 12 s, fermé par son bouton. L'état du dépôt est inchangé et la branche reste `develop`. Les constantes Rust (`src-tauri/src/working_tree.rs:171-172`) sont conformes et non modifiées. |
| integrer-une-branche CA-14 | couvert | `RefContextMenuOperation.test.ts` : entrées `aria-disabled`, sans texte de raison, infobulle au survol et au focus, aucun callback appelé. `e2e/operation-guard.spec.ts`, avec un merge lancé au terminal : mêmes entrées, infobulle « Operation in progress. » au focus. Le code (`RefContextMenu.svelte:208-209`, `tip` sur Merge et Rebase) fait passer l'entrée en désactivée par `tip`, via les lignes 431 et 525. La raison d'identité reste écrite dans l'entrée (test « No profile. »). |
| integrer-une-branche CA-15 | couvert | `e2e/git-errors.spec.ts`, merge et rebase avec un fichier non suivi écrasé : `Toast` unique, « Merge failed: » / « Rebase failed: », « Details » qui montre la sortie brute, toujours là après 12 s, ni `MERGE_HEAD` ni `rebase-merge` ni `rebase-apply`, état inchangé. |
| integrer-une-branche CA-18 | couvert | `expect(toasts(page)).toHaveCount(0)` dans les e2e de merge réussi, rebase réussi et conflits de merge et de rebase (`ConflictResolver` ouvert). Dans le code, le `catch` de `integrate` est le seul émetteur et le chemin de succès n'émet rien. |

Les tests e2e sans rouge probant prouvent bien leur critère. Chacun asserte la présence du `Toast`, son absence de « Details » ou sa persistance après 12 s, et l'absence de l'ancienne ligne `p.error`. Aucun ne passerait avec l'ancien comportement : `checkoutNotice` rendait un `p.error`, et sans le `Toast` `toHaveCount(1)` échoue. Le test CA-14 n'aurait pas passé sans `tip`.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · déjà à jour, refus, erreur de Git, succès, conflit, opération en cours · 1500×900, 1920×1080, 1280×720 | conforme (via les e2e et le code) | — |

Je n'ai pas pris de captures dédiées : les e2e ont parcouru chaque état aux trois tailles. Je n'ai pas vérifié le rendu visuel des thèmes Neon et Kraken, ni clair et sombre. Le diff ne crée aucun style : `Toast` (S-77) et `ReasonTip` (S-83) existent déjà, et seul le style `.notice` est retiré.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun. | — |

Le périmètre est respecté : pas de changement de contrat, de dépendance ni de Rust. `checkoutNotice` reste utilisé par les autres gestes (`History.svelte` : `p.error`). Le README est mis à jour, avec le point de rattrapage « Operation in progress. » en infobulle.

## Pour l'humain
RAS
