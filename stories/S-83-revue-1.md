# Revue S-83 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `CommitDetail.test.ts`, `OperationBlocked.test.ts`, `RefContextMenuBranch.test.ts`, `RefContextMenuOperation.test.ts`, `History.test.ts` | ✅ 180 tests |
| `pnpm e2e` sur `checkout`, `git-errors`, `operation-guard`, `branch-manage`, `branch-remote-delete` | ✅ 52 tests |
| Script Playwright jetable hors dépôt (mesure des boîtes du menu et des infobulles, 1280×720, merge en cours au terminal) | Régression constatée, voir problème 1. Serveur arrêté. |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| gerer-les-branches CA-6 | partiel | `e2e/checkout.spec.ts:299-330` ne teste que le double-clic dans `BranchSidebar`. Le sélecteur, le clic droit et « Create branch here » refusé n'ont aucun test. |
| gerer-les-branches CA-13 | couvert | `RefContextMenuBranch.test.ts:53-70` et `e2e/branch-manage.spec.ts:185-200`. |
| gerer-les-branches CA-20 | couvert | `RefContextMenuOperation.test.ts`, `CommitDetail.test.ts`, `OperationBlocked.test.ts` et `e2e/operation-guard.spec.ts`. |
| gerer-les-branches CA-22 | partiel | Testés : checkout (`git-errors.spec.ts:63-90`) et « Delete from origin » (`branch-remote-delete.spec.ts:155-184`). Création, Rename et « Delete local » refusés par Git : aucun test. |
| gerer-les-branches CA-25 | partiel | Aucun test n'affirme l'absence de `Toast` pour une création, un Rename ou un « Delete local » réussis, ni pour les confirmations de « Delete local » et « Delete from origin » suivies de Cancel ou Échap. |

## Interface
| Écran · état · taille | Écart |
|---|---|
| History · menu `RefContextMenu` sans opération · 1280×720 | 1 |
| History · opération en cours, entrées atténuées avec infobulle au focus · 1280×720 | 1 (l'infobulle est bien placée, sans rognage) |
| History · sélecteur de branche bloqué, infobulle au focus · 1280×720 | conforme |
| Autres états et tailles | non capturés ; aucun écart vu dans le code |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/lib/components/RefContextMenu.svelte:514-531`, `src/lib/components/ReasonTip.svelte:55-58` | `ReasonTip` enveloppe toutes les entrées dans un `span.tip-wrap` en `display: block`. Le bouton `.entry` n'est plus étiré : Checkout 78 px, Rename 69 px, « Delete local » 91 px de large dans un menu de 253 px, Rebase 243 px. Fond de survol et zone cliquable réduits au texte. Régression de tous les menus. | Entrées pleine largeur (par exemple `.entry { width: 100%; box-sizing: border-box }`, ou ne pas envelopper les entrées sans `tip`). Assertion de largeur dans un test. |
| 2 | bloquant | `e2e/checkout.spec.ts:299-330` | CA-6 : seul le double-clic de `BranchSidebar` est testé. | Tester sélecteur, clic droit, « Create branch here » : `Toast` sans « Details », aucune ligne de message ailleurs, aucune branche créée ni déplacée. |
| 3 | bloquant | `e2e/git-errors.spec.ts` | CA-22 : création, Rename et « Delete local » refusés par Git sans test ; paramètre `toast` de `writeBranches` (`App.svelte:1752-1764`) et `askDeleteBranch` (`App.svelte:1812`) non exercés. | Un e2e par geste manquant : `Toast` d'une ligne, « Details » avec sortie brute, encore là après 12 s, rien changé. |
| 4 | bloquant | `e2e/branch.spec.ts`, `e2e/branch-manage.spec.ts` | CA-25 : aucune assertion d'absence de `Toast` après création, Rename, « Delete local » réussis ni après confirmations annulées (Cancel, Échap). | `expect(toasts(page)).toHaveCount(0)` après chaque geste réussi et chaque confirmation annulée. |
| 5 | mineur | `README.md`, paragraphe « Renommer et supprimer » | Phrase finale « Un refus de Git donne un message d'une ligne sous l'en-tête, avec « Details » » contredit le nouveau texte ; phrase « …sur une autre, le plan est lu d'abord… » a perdu son sujet. | Supprimer l'ancienne phrase, reformuler. |
| 6 | mineur | `e2e/operation-guard.spec.ts:150` | `if ((await button.count()) === 0) continue;` rend la boucle muette si le bouton disparaît. | Asserter la présence des boutons attendus. |

## Pour l'humain
- **pour information** : `CommitDetail.svelte` (`pickReason`) et les autres entrées du `RefContextMenu` (`disabled`) gardent l'ancienne forme, comme la fiche le prévoit. Le champ `tip` est la forme commune pour S-84, S-85, S-86 et S-91 ; corriger la largeur d'entrée (problème 1) avant de la réutiliser.
