# Revue S-107 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/discardCount.test.ts` | ✅ 4 tests |
| `pnpm test:js` sur `App.busy`, `WorkingChanges`, `DiscardDialog`, `RefContextMenuFile` | ✅ 89 tests |
| `pnpm test:rs -p octogit-git discard_all` | ✅ 2 tests |
| `pnpm e2e e2e/discard-all.spec.ts e2e/identity-gestures.spec.ts` | ✅ 25 tests |
| `pnpm e2e e2e/discard-all.spec.ts` (relance) | ✅ 14 tests, stable |
| Captures Playwright de `WorkingChanges` (focus sur le bouton) et du dialogue, à 1500×900 et 1920×1080 | voir Interface. Application démarrée et arrêtée dans un `finally` : aucun processus ne reste. |

Rouge non constaté pour les tests de critère. Examinés un par un et acceptés : leurs assertions portent sur le texte exact du dialogue, sur `git status --porcelain` avant et après, sur le contenu des fichiers, sur `aria-disabled` et sur la présence ou l'absence de dialogue.

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| preparer-un-commit CA-33 | couvert | `src/App.busy.test.ts` ; `e2e/discard-all.spec.ts` |
| CA-36 | partiel | Bouton, nom accessible, atténué sur arbre propre : `WorkingChanges.test.ts` et e2e. Infobulle « Discard all changes » tronquée à 1500×900 (problème 1). |
| CA-37 | couvert | `src/lib/discardCount.test.ts` ; e2e « CA-37 » |
| CA-38 | couvert | `crates/git/tests/discard_all.rs` ; e2e « CA-38 » |
| CA-40 | couvert | e2e merge en conflit et Pop en conflit ; `WorkingChanges.test.ts`, `RefContextMenuFile.test.ts` |
| CA-41 | couvert | ajouts d'`e2e/identity-gestures.spec.ts` |
| resoudre-les-conflits CA-16 | couvert | mêmes e2e que CA-40 |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `WorkingChanges` · bouton « Discard all » au repos · 1500×900 | conforme | — |
| `WorkingChanges` · focus clavier avec infobulle · 1500×900 | écart | 1 |
| `WorkingChanges` · focus clavier avec infobulle · 1920×1080 | non capturé séparément ; débordement à craindre sur tout panneau collé au bord droit | 1 |
| `DiscardDialog` · décompte à trois types, Cancel au focus, bouton danger · 1500×900 et 1920×1080 | conforme | — |
| Atténué, un seul type, dépôt sans commit, `Toast`, dépôt non conforme | vérifiés par les e2e, pas par captures | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/lib/components/WorkingChanges.svelte` (`ReasonTip` « Discard all changes », `placement="below"`) ; `src/lib/components/ReasonTip.svelte:63` (`left: 50%`) | Bouton collé au bord droit du panneau. À 1500×900, l'infobulle centrée déborde du viewport : on lit « Discard all cha… ». Elle masque aussi le bouton « Stage all » voisin. `e2e/discard-all.spec.ts` ne le voit pas (`toHaveText` passe sur un texte coupé). Écart à CA-36 et à « rien ne déborde ». | Infobulle entièrement dans le viewport, alignée à droite du bouton ou bornée. Ne pas changer les autres usages de `ReasonTip` sans nécessité. Ajouter une assertion de position (boîte de l'infobulle dans le viewport) au test de CA-36. |
| 2 | mineur | `src/lib/discardCount.ts:36-38` ; `src/App.svelte:524-527` | Décompte relu en direct depuis `workingTree`. Si l'arbre devient propre pendant que le dialogue est ouvert ou `busy`, `discardSentence` reçoit trois zéros et affiche « undefined files will be lost. ». | Figer le décompte à l'ouverture du dialogue, ou ne rien afficher de faux quand le total est nul. |

## Pour l'humain
- **pour information** : `pnpm e2e` affiche l'avertissement Svelte `derived_inert` dans les deux e2e de conflit de `discard-all.spec.ts` (merge et Pop). Origine non établie (cette story ou préexistant). Aucun test n'échoue dessus.
