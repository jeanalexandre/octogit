# Revue S-86 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `RefContextMenuRebase.test.ts`, `InteractiveRebase.test.ts`, `rebasePlan.test.ts` | ✅ 46 tests passent |
| `pnpm e2e` sur `interactive-rebase`, `inapplicable`, `dirty-refusal`, `git-errors` | ✅ 51 tests passent |
| Recherche d'anciens textes ou sélecteurs restés dans `e2e` et `src` (`first commit cannot`, `.failure`, `start-rebase-reason`, `toBeDisabled` sur Start rebase) | ✅ plus aucune trace dans les tests ni le code de l'écran. Les `.failure` restants sont des styles d'autres composants. |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| nettoyer-une-branche CA-2 | couvert | `RefContextMenuRebase.test.ts` : `aria-disabled`, aucun `.reason`, infobulle au survol et au focus, clic et Entrée sans effet. `e2e/inapplicable.spec.ts` : commit racine, HEAD détachée, commit hors branche sans infobulle. |
| nettoyer-une-branche CA-3 | couvert | `App.svelte:1608-1612` émet `Toast` d'erreur sans « Details ». `e2e/inapplicable.spec.ts` : un seul `Toast`, encore là après 12 s, écran non ouvert, état inchangé, aucun rebase en cours. |
| nettoyer-une-branche CA-7 | couvert | `rebasePlan.ts:136-142` : textes exacts. `InteractiveRebase.test.ts` et `e2e/interactive-rebase.spec.ts` : `aria-disabled`, infobulle au survol et au focus, aucun `.reason` dans le pied, clic sans effet, infobulle disparue quand la cause disparaît. |
| nettoyer-une-branche CA-11 | couvert | `App.svelte:1661-1665` (`emitGitError`) et `e2e/dirty-refusal.spec.ts` : un `Toast` sans « Details », encore là après 12 s, aucune ligne ni alerte dans l'écran, Start rebase reste utilisable, état inchangé. |
| nettoyer-une-branche CA-17 | couvert | `e2e/git-errors.spec.ts` : message d'une ligne, « Details » avec la sortie brute, `Toast` encore là après 12 s, aucune ligne dans l'écran, pas de `rebase-merge` ni `rebase-apply`. Voir le point 2 de « Pour l'humain » sur le hook. |
| nettoyer-une-branche CA-18 | couvert | `e2e/interactive-rebase.spec.ts` : fin sans conflit, ligne « ✓ Rebase complete · 6 → 3 commits. » visible et 0 `Toast` ; conflit, 0 `Toast`. La ligne « Rebase complete » reste dans `InteractiveRebase.svelte`. |

## Tests sans rouge probant
- **`InteractiveRebase.test.ts`, ligne « Rebase complete » gardée (CA-18)** : non bloquant. Garde de non-régression sur un comportement déjà en place.
- **e2e CA-3, CA-11, CA-17** : non bloquants. L'ancien code affichait une ligne `.failure` ou `p.error` et n'émettait aucun `Toast` ; les assertions auraient échoué. Établi en lisant le diff, sans rejouer l'ancien code.
- **e2e CA-18** : `toasts(page).toHaveCount(0)` échouerait si un `Toast` de succès était émis. Probante.
- **CA-17 avec un hook `pre-rebase`** : Git refuse avant la première étape et sa sortie brute alimente « Details ». Probant pour le critère.

## Interface
Pas de captures. Le contrôle repose sur les e2e (survol, focus, 3 tailles d'écran, bornes du bouton Start rebase) et sur la lecture du code.
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · entrée « Interactive rebase from here » atténuée avec infobulle · 3 tailles | conforme (e2e `inapplicable`) | — |
| History · plage avec merge, `Toast` sans « Details » · 3 tailles | conforme (e2e) | — |
| InteractiveRebase · Start rebase atténué avec infobulle, cause retirée, aucun texte dans le pied · 3 tailles | conforme (e2e) | — |
| InteractiveRebase · refus, en cours, terminé · 3 tailles | conforme (e2e) | — |
| Neon, Kraken, sombre, clair | conforme au code : tokens existants, `ReasonTip` partagé de S-83 | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `App.svelte:1659-1665` | Si `read_range_length` échoue après un rebase réussi, le `catch` émet un `Toast` d'erreur et renvoie `refused`. L'écran ne passe pas à « terminé » alors que le rebase a eu lieu. Cas rare, comportement déjà existant avec la ligne `failure`. | Distinguer ce cas du refus de lancement si on veut le traiter. Non requis ici. |

## Pour l'humain
- **pour information** : pas de captures ; l'écran n'a pas été vu à l'œil dans les quatre thèmes, seulement testé en e2e et relu dans le code.
- **pour information** : CA-17 cite un fichier non suivi écrasé ; le test utilise un hook `pre-rebase` qui refuse. Même chemin (refus de Git avant la première étape, sortie brute en « Details »), mais pas la sortie réelle d'un « untracked files would be overwritten ».
