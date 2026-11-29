**à corriger**

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `src/App.busy.test.ts`, `SyncButton.test.ts`, `PushButton.test.ts` et `History.test.ts` | ✅ 169 tests passent |
| `pnpm e2e` sur sync, pull, push, push-remote, force-push, git-errors, busy-buttons, dirty-refusal, fix-commit-identity, reset, integrate, interactive-rebase, keyboard et toast | ✅ 156 passent, 4,2 min, un seul passage (stabilité non relancée) |
| Captures Playwright (script jetable dans le scratchpad, serveur arrêté ensuite) | ✅ rien ne tourne après la revue, `git status` inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| synchroniser CA-3 | couvert | `e2e/sync.spec.ts` : un seul Toast « Fetched all remotes. », `FetchStatus` à zéro, branches locales intactes |
| CA-4 | couvert | `e2e/pull.spec.ts:50-51` ; `App.busy.test.ts:201` |
| CA-5 | couvert | `e2e/pull.spec.ts:70-96` : sans « Details », encore affiché après 12 s, fermeture par le bouton |
| CA-6 | **partiel** | Aucun test ne vérifie le Toast « Pulled … from origin. » après Pull (rebase). `e2e/pull.spec.ts:145-166` ne contrôle que le graphe et `alert` = 0. `App.busy.test.ts:201` n'exerce que `pullFfOnly`. Voir problème 2. |
| CA-9 | couvert | `e2e/pull.spec.ts:99-120` et `e2e/dirty-refusal.spec.ts` |
| CA-10 | couvert | `e2e/pull.spec.ts:197` (existant) ; `SyncButton.test.ts` |
| CA-13 | couvert | `e2e/push.spec.ts` ; `e2e/push-remote.spec.ts` |
| CA-14 | couvert | `e2e/push-remote.spec.ts` ; `App.busy.test.ts:268` |
| CA-15 | **partiel** | Pas de lien « Details » sur le Toast. `e2e/push.spec.ts` et `App.busy.test.ts:255` affirment même son absence. Voir problème 1. |
| CA-16, integrer CA-10, revenir CA-16, nettoyer CA-15 | couvert | `PushButton.test.ts`, `force-push.spec.ts`, `reset.spec.ts` |
| CA-17 | couvert | `e2e/force-push.spec.ts` |
| CA-19 | couvert | `SyncButton.test.ts`, `PushButton.test.ts`, `App.busy.test.ts:315-354`, `e2e/busy-buttons.spec.ts` |
| CA-20 | couvert | `e2e/git-errors.spec.ts` |
| CA-21 | couvert | `SyncButton.test.ts` et `PushButton.test.ts` |
| CA-27 | couvert | `PushButton.test.ts` ; contraste déjà dans `contrast.test.ts:79` |
| CA-28 | couvert | `e2e/pull.spec.ts:122-143` ; `App.busy.test.ts:213` |
| CA-29 | couvert | `e2e/sync.spec.ts`, `e2e/pull.spec.ts`, `e2e/push.spec.ts` |

Tests sans rouge probant : prouvent leur critère, sauf `App.busy.test.ts:255` et `e2e/push.spec.ts` (CA-15 : valident l'absence de « Details ») ; rien ne couvre CA-6 en Pull rebase.

## Interface
Conforme sur Push bloqué (1280×720), Push après Amend (1280×720), Toast simple après Push (1500×900). Non capturés : Pull « Not published », refus de Pull, Neon et Kraken clair et sombre, Halo, 1920×1080 (couverts par Vitest et e2e).

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/App.svelte:~920-940` (`runPush`, `emitGitError`), `crates/git/src/push.rs:38-39,153-154`, `e2e/push.spec.ts:~140`, `App.busy.test.ts:255-266` | La spec CA-15 et la fiche exigent un Toast « avec un lien Details ». Le Display de `PushError::Rejected` omet `output` alors que l'erreur le porte. Le Toast n'a pas de « Details », et deux tests affirment cette absence. | Le refus de distante en avance porte « Details » avec la sortie brute (`output` de `Rejected`) ; les deux tests l'exigent. Un changement Rust est à signaler à `/story`. |
| 2 | bloquant | `e2e/pull.spec.ts:145-166`, `src/App.busy.test.ts:201` | CA-6 : aucun test du Toast « Pulled develop from origin. » après Pull (rebase). | Ajouter l'assertion au test CA-6 de `e2e/pull.spec.ts`. |
| 3 | mineur | `src/App.svelte:892-893` | Commentaire de `push()` coupé à ~130 caractères au lieu de 120. | Re-rédiger le bloc. |
| 4 | mineur | `src/App.svelte:~1087-1089` (`pull`) | « Already up to date. » dépend du `behind` d'avant le lancement ; faux si la distante a avancé depuis le dernier fetch. Prescrit par la fiche. | Aucune correction ; voir « Pour l'humain ». |

## Pour l'humain
- **à décider** : CA-15 demande « Details » sur le refus « distante en avance », la fiche le conditionne à l'existence d'une sortie brute, qui existe côté Rust (`PushError::Rejected.output`). Exposer `output` dans le message d'erreur (crate `git`, hors périmètre déclaré), ou amender la spec CA-15 ?
- **pour information** : « Already up to date. » est affiché sur la foi du `behind` connu avant le Pull ; il peut être faux si la distante a avancé depuis le dernier fetch. Choix imposé par la fiche.
