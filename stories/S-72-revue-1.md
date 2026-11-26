# Revue S-72 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir <wt> test:js` sur FileStatusIcon, CommitDetail, WorkingChanges, ResetHardDialog, ConflictResolver, DiffView, DiffViewWorking, contrast, History (9 fichiers) | OK 252/252 |
| `pnpm --dir <wt> test:rs -p octogit-git auto_merged_file_carries_its_status` | OK 1 passé |
| `pnpm --dir <wt> e2e e2e/contrast.spec.ts -g "CA-18"` (8 apparences × 3 tests) | OK 24/24 |
| `pnpm --dir <wt> e2e e2e/working-changes.spec.ts e2e/conflict-resolver.spec.ts e2e/reset.spec.ts e2e/stash.spec.ts` | OK 85/85 |
| `pnpm --dir <wt> e2e e2e/refs.spec.ts -g "CA-24\|CA-25"`, puis CA-24 seul | ECHEC : CA-24 échoue 2 fois sur 2 en isolé, `refs.spec.ts:185` (ligne antérieure à la story, avant tout clic) ; CA-25 OK |
| Script Playwright jetable (`node …/scratchpad/shots.mjs`) : captures et relevé du `title`, de l'`aria-label` et de la taille de chaque icône, serveur démarré puis arrêté par le script | OK ; port 1421 libre après la revue ; `git status` inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-24 | couvert (M / A / D) ; → à décider | `CommitDetail.test.ts` (icône 16 px, infobulle, aucune lettre), `FileStatusIcon.test.ts`, `e2e/contrast.spec.ts` (CommitDetail réel) ; captures : crayon, −, + sur « Rework files ». Le cas → vient d'un statut `renamed` forcé par cast que le cœur ne produit jamais (voir « Pour l'humain »). |
| explorer-l-historique CA-42 | couvert (M / A / D) ; → à décider | `DiffView.test.ts` (« CA-42 », l'icône suit le fichier) ; captures DiffView commit : Modified, puis Deleted, puis Added |
| preparer-un-commit CA-3 | **partiel** | `WorkingChanges.test.ts` injecte `status: "untracked"` par cast `as unknown as`. En réalité, un fichier non suivi arrive en `added` (`crates/git/src/working_tree.rs:89`) et s'affiche « + Added » : `e2e/working-changes.spec.ts:75` l'affirme même pour `notes.txt`, non suivi selon `fixtures/wip.sh:14`. Problème 1. |
| preparer-un-commit CA-31 | **partiel** | Même cause : `DiffViewWorking.test.ts` force `untracked` ; la capture de DiffView en mode travail sur `notes.txt` (non suivi) montre « + Added ». Problème 1. |
| revenir-en-arriere CA-13 | couvert | `ResetHardDialog.test.ts`, `e2e/reset.spec.ts:175-182` ; captures aux 3 tailles |
| resoudre-les-conflits CA-1 | couvert | `crates/git/tests/conflict.rs` (M, A, D, R d'Auto-merged, `None` ailleurs), `ConflictResolver.test.ts`, `e2e/conflict-resolver.spec.ts` ; captures : ⚠, ✓, crayon |
| choisir-l-apparence CA-18 | couvert | `contrast.test.ts:130` (tokens) et `e2e/contrast.spec.ts` (contraste mesuré sur le fond réel, 8 apparences, ligne sélectionnée ou survolée) |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| CommitDetail · M / D / A · 1500×900 (8 apparences) | conforme | — |
| CommitDetail · M / D / A · 1920×1080, 1280×720 | conforme | — |
| WorkingChanges · Unstaged (modifié, non suivi) et Staged · 1500×900 (8 apparences), 1920×1080, 1280×720 | écart : le fichier non suivi porte + « Added » au lieu de ? « Untracked » | 1 |
| WorkingChanges · ligne survolée · 1500×900 | conforme | — |
| DiffView · commit, fichier de chaque statut · 3 tailles | conforme | — |
| DiffView · travail, fichier non suivi · 3 tailles | écart : + « Added » | 1 |
| DiffView · indexé, fichier modifié · 3 tailles | conforme | — |
| ResetHardDialog · 3 fichiers · 3 tailles | conforme | — |
| ConflictResolver · Conflicted / Resolved / Auto-merged, ligne sélectionnée · 1500×900 (8 apparences), 1920×1080, 1280×720 | conforme (les `!` et `·` ont disparu) | — |
| Infobulles | `title` et `aria-label` relevés sur chaque icône, conformes au nom du statut | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `crates/git/src/working_tree.rs:87-89`, `src-tauri/src/working_tree.rs:36-39`, `src/lib/bindings.ts` (`ChangeStatusView`) | Un fichier non suivi est rendu `Added`. CA-3 et CA-31 exigent ? « Untracked ». La fiche demandait d'étendre `ChangeStatusView` si une icône l'exige, ce que fait le ?. Aucun écran réel n'affiche jamais ?. | Ajouter un statut `Untracked` au cœur (`ChangeStatus`), à la vue et aux bindings (régénérés par `pnpm gen:bindings`), produit pour `DirStatus::Untracked`. Vérifier que les usages qui testent `Added` restent justes (compte de la ligne WIP, `reset.rs:108`, Discard « will be deleted. », DiffView en ajout complet). Ajouter un test Rust : un fichier non suivi donne `Untracked`. |
| 2 | bloquant | `src/lib/components/WorkingChanges.test.ts` (test « each status is a 16 px icon… »), `src/lib/screens/DiffViewWorking.test.ts` (« CA-31 »), `e2e/working-changes.spec.ts:75` | Les tests du ? injectent `"untracked"` par `as unknown as` et passent sans que le critère soit tenu. Le e2e affirme « Added » pour un fichier non suivi, c'est-à-dire l'inverse de CA-3. | Retirer le cast, qui devient inutile une fois le type étendu. Faire affirmer à `e2e/working-changes.spec.ts:75` `["Modified", "Untracked"]` pour `file.txt` et `notes.txt`. Faire vérifier l'icône ? d'un vrai fichier non suivi en DiffView mode travail (e2e ou test sur données du pont). |

## Pour l'humain
- **à décider** : CA-24, CA-42, CA-3 et CA-31 prévoient l'icône → « Renamed » dans `CommitDetail`, `DiffView` et `WorkingChanges`. Or ces écrans ne détectent pas les renommages : le choix est antérieur et le README dit « renommages non détectés ». Un fichier renommé y apparaît donc en − et +, et → ne s'affiche que dans `ConflictResolver`. Deux options : accepter cet écart à la spec, ou planifier la détection des renommages (lecture de l'état et du diff de commit) dans une story.
- **pour information** : le e2e « explorer-l-historique CA-24 » de `refs` échoue 2 fois sur 2 même lancé seul, sur son assertion d'avant clic (aucun `CommitDetail` à l'ouverture). Or un arbre propre sélectionne désormais le dernier commit, donc ce test semble cassé depuis lors, pas seulement instable. Ses assertions d'icônes, ajoutées par cette story, ne s'exécutent jamais. CA-24 reste prouvé par les tests unitaires et par `e2e/contrast.spec.ts`.

Captures : `/private/tmp/claude-501/-Users-jaja-Dev-Perso-octogit/905f42bc-0c81-48c0-8f71-5ca554a39983/scratchpad/shots/` (script : `/private/tmp/claude-501/-Users-jaja-Dev-Perso-octogit/905f42bc-0c81-48c0-8f71-5ca554a39983/scratchpad/shots.mjs`).
