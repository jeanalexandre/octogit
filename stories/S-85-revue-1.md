# Revue S-85 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-85 test:js` sur `RefContextMenuInapplicable`, `RefContextMenuOperation`, `RefContextMenu`, `CommitDetail`, `History` | ✅ 5 fichiers, 195 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit-wt/S-85 e2e` sur `cherry-pick`, `dirty-refusal`, `git-errors`, `inapplicable`, `operation-guard`, `reset` | ✅ 67 passés, aux 3 tailles d'écran |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| revenir-en-arriere CA-6 | couvert | `e2e/inapplicable.spec.ts` (cherry-pick vide) : un seul `Toast`, texte « … brings no changes to feature/profiles. », pas de « Details », aucun `main.history p.error`, `Toast` encore là après `fastForward(12_000)`, dépôt inchangé. Le code fait `emitGitError` dans le `catch` de `pickFromTarget` (`src/App.svelte:1459`). |
| revenir-en-arriere CA-7 | couvert | `e2e/dirty-refusal.spec.ts` : cherry-pick puis revert, un seul `Toast`, pas de « Details », encore là après 12 s, fermeture par « Close notification », état du dépôt inchangé. |
| revenir-en-arriere CA-8 | couvert | `e2e/git-errors.spec.ts` : cherry-pick et revert refusés. Un `Toast` d'une ligne, « Details » montre la sortie brute (`pre`), encore là après 12 s, aucune ligne `p.error`. Pour reset Soft/Mixed, la décision 1 de la fiche est appliquée (`src/App.svelte:1436`). |
| revenir-en-arriere CA-9 | couvert | `RefContextMenuInapplicable.test.ts` et `CommitDetail.test.ts` passent. `e2e/inapplicable.spec.ts` : `aria-disabled`, texte de raison absent de l'entrée, infobulle « No current branch. » au focus, clic forcé et Entrée sans effet, aucun `Toast`. `CommitDetail` : pas de `title`, infobulle au focus. |
| revenir-en-arriere CA-20 | couvert | Mêmes tests avec « Merge commits cannot be cherry-picked or reverted. ». Le sous-menu Reset reste disponible : le code ne touche que `pickTip`. |
| revenir-en-arriere CA-21 | couvert | `e2e/operation-guard.spec.ts` : Soft, Mixed et Hard en `aria-disabled`, sans texte, infobulle « Operation in progress. » au focus. `RefContextMenuOperation.test.ts` passe. |
| revenir-en-arriere CA-22 | couvert | `toasts(page)` à 0 après cherry-pick, revert, Soft, Mixed, Hard (`e2e/cherry-pick.spec.ts`, `e2e/reset.spec.ts`), à l'ouverture de `ResetHardDialog`, et après Cancel ou Échap. |

Sur les tests sans rouge constaté : les assertions de CA-6, 7, 8 attendent la présence d'un `Toast` (`toHaveCount(1)`). Elles échoueraient sur l'ancien code, qui écrivait dans `checkoutNotice` et `p.error`. Elles contrôlent aussi l'absence de `p.error` et de « Details ». Pour CA-9, 20 et 21, elles exigent l'absence du texte dans l'entrée et la présence du `role="tooltip"`, qui n'existaient pas avant. Les « aucun `Toast` » de CA-22 sont placés après des attentes d'effet (graphe, dialogue fermé), donc ils ne passent pas à vide.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `History` · `Toast` cherry-pick vide, refus, erreur Git · 1500×900, 1920×1080, 1280×720 | conforme (e2e aux 3 tailles ; composant `Toast` inchangé) | — |
| `History` · HEAD détachée, merge, opération en cours : infobulles au focus · 3 tailles | conforme (e2e aux 3 tailles ; `ReasonTip` de S-83 réutilisé, sans `overflow` sur le menu) | — |
| Neon et Kraken, sombre et clair | non vérifié visuellement | — |

Je n'ai pas pris de captures Playwright avec fixtures. Les contrôles ci-dessus viennent des e2e et de la lecture du code. Le diff n'ajoute ni couleur ni CSS : l'infobulle et le `Toast` sont ceux de S-77 et S-83.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun | — |

Périmètre :
- Aucun contrat, dépendance ni fichier généré modifié.
- Aucune modification de `ux.md` ni de `stack.md`.
- La raison d'identité garde sa forme actuelle (`title`), comme la fiche le demande.
- La fiche a pris une section « Worktree » dans le diff : ajout habituel de `/story`.

Documentation : `README.md` modifié pour reset Soft/Mixed et pour cherry-pick/revert.

## Pour l'humain
- **pour information** : je n'ai pas contrôlé le rendu visuel des thèmes Neon et Kraken (sombre et clair), faute de captures avec fixtures.
