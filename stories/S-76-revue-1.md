# Revue S-76 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/lib/components/CommitDetail.test.ts src/lib/components/WorkingChanges.test.ts src/lib/screens/DiffView.test.ts src/lib/screens/DiffViewWorking.test.ts` | ✅ 86/86 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-git --test rename` | ✅ 9/9 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/diff-view.spec.ts e2e/working-changes.spec.ts` | ✅ 19/19 |
| Contre-épreuve 1 sur une copie hors dépôt : `FileStatusIcon` rend « Modified » et un crayon pour `renamed`, puis `test:js … -t rename` | ❌ attendu : les tests Vitest CommitDetail, DiffView et WorkingChanges de la story échouent tous les trois |
| Contre-épreuve 2 sur la copie : `CommitDetail`, `WorkingChanges` et `DiffView` affichent « ancien → nouveau », puis `test:js … -t rename` | ❌ attendu : les trois tests échouent |
| Preuve par le pont (`octogit-bridge preview_reset_hard`) sur `fixtures/rename.sh` | `files` = `loose.txt` deleted et `staged-new.txt` renamed (voir problème 1) |
| Captures Playwright faites par un script jetable (serveur `pnpm dev:web` lancé puis arrêté, port 1420 libre ensuite) | ✅ 9 états × 3 tailles |

Jugement des tests transmis sans rouge probant :
- **Vitest `CommitDetail`, `WorkingChanges` et `DiffView` (CA-24, CA-3, CA-42)** : ils prouvent leur critère. Ils passaient dès l'écriture parce que l'interface de S-72 acceptait déjà `renamed`. Les deux mutants hors dépôt les font pourtant échouer tous les trois : icône ou infobulle autre que « Renamed », et ancien chemin affiché.
- **e2e `diff-view.spec.ts` (CA-24, CA-42)** : il prouve son critère. Sans la détection côté Rust, « Move files » aurait 6 lignes au lieu de 4, `toHaveText([...4 chemins])` échouerait, et « File 1 / 4 » aussi. Le diff de `report-v2.txt` ne vérifie qu'une ligne retirée et une ajoutée, ce qui exige que l'ancien contenu serve de côté « avant ».
- **e2e `working-changes.spec.ts` (CA-3, CA-31)** : il prouve son critère. Sans la détection, Staged compterait 2 fichiers au lieu de 1 et l'en-tête de `DiffView` afficherait « Added ».

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-24 | couvert | `crates/git/tests/rename.rs:66` et `:81` (merge comparé au premier parent) ; `src/lib/components/CommitDetail.test.ts:187` ; `e2e/diff-view.spec.ts:103` |
| explorer-l-historique CA-42 | couvert | `crates/git/tests/rename.rs:91`, `:105`, `:114` ; `src/lib/screens/DiffView.test.ts:124` ; `e2e/diff-view.spec.ts:103` |
| preparer-un-commit CA-3 | couvert | `crates/git/tests/rename.rs:122`, `:160` (décision 1a) ; `src/lib/components/WorkingChanges.test.ts:131` ; `e2e/working-changes.spec.ts:80` |
| preparer-un-commit CA-31 | couvert | `crates/git/tests/rename.rs:143`, `:152` ; `src/lib/screens/DiffViewWorking.test.ts:105` (décision 2a) ; `e2e/working-changes.spec.ts:80` |

## Interface
Tous les états conformes à `ux.md` et à la maquette, aux trois tailles (1500×900, 1920×1080, 1280×720) : `WorkingChanges` (renommage indexé, déplacement non indexé, ligne focalisée), `CommitDetail` « Move files » et « Merge side » (sélectionné ou non), `DiffView` commit (renommage pur, renommage modifié), indexé (Unstage file seul actif), travail (déplacement non indexé, `Untracked`). Aucun écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `crates/git/src/reset.rs:102-116` (effet de `crates/git/src/working_tree.rs:96-109`) | `reset_hard_loss` lit `read_working_tree`, qui détecte maintenant les renommages indexés. `ResetHardDialog` affiche donc un renommage, ce que la fiche classe dans « Hors périmètre » (« détection de renommage dans `ResetHardDialog` »). Preuve par le pont sur `fixtures/rename.sh` : `files` = `[loose.txt deleted, staged-new.txt renamed (oldPath staged-old.txt)]`, donc « 2 modified files » au lieu des 3 entrées d'avant (`staged-new.txt` added, `staged-old.txt` deleted). La fiche demandait de vérifier ce site (l. 41). | Dans `reset_hard_loss`, rendre une entrée `Renamed` de `staged` en deux entrées : `Deleted` sur `old_path` et `Added` sur `path`, avec `old_path: None`, comme avant la story. Ajouter un test, par exemple dans `crates/git/tests/rename.rs` ou `crates/git/tests/reset.rs`, sur `fixtures/rename.sh` : `reset_hard_loss(…, "HEAD")` liste `loose.txt` Deleted, `staged-new.txt` Added et `staged-old.txt` Deleted. |
| 2 | mineur | `crates/git/src/stage.rs:105-109` | Le refus côté cœur de `move_lines` en mode indexé sur un renommage (décision 2a) n'a aucun test Rust. Seule l'interface est couverte, par `DiffViewWorking.test.ts`. | Un test dans `crates/git/tests/rename.rs` : `unstage_lines` sur `staged-new.txt` rend l'erreur « A renamed file is unstaged as a whole » et l'index ne change pas. |
| 3 | mineur | `src-tauri/src/detail.rs` (`FileChangeView.old_path`, l. ~25) | `FileDiffView.old_path` a `#[specta(optional)]`, mais `FileChangeView.old_path` ne l'a pas. À cause de cet écart, la génération scinde `WorkingTreeView`, `CommitDetailView`, `ResetLossView` et `WorkingTreeChanged` en `_Serialize` / `_Deserialize`, et change le type rendu de 8 commandes et d'un événement dans `src/lib/bindings.ts`. | Ajouter `#[specta(optional)]` à `FileChangeView.old_path` (comme `FileDiffView`), puis relancer `pnpm gen:bindings`, pour limiter le contrat généré au seul champ ajouté. |

## Pour l'humain
- **à décider** : dans `DiffView` en mode indexé, un renommage pur (contenu identique) affiche « +0 −0 » et « No more changes in this file », un message prévu pour « le dernier bloc passé ». Ni `ux.md` ni les specs ne décrivent cet état. En mode commit, le même renommage montre tout le fichier en contexte.
- **pour information** : `WorkingChanges` détecte les renommages par `gix`, tandis que le diff indexé et Unstage file passent par `git diff-index -M`. Les deux appliquent le même seuil de 50 %. Ils peuvent toutefois apparier différemment quand plusieurs fichiers supprimés ont un contenu identique : la ligne affichée et l'ancien chemin défait par Unstage ne seraient alors pas les mêmes.
