# Revue S-72 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir <wt> test:rs -p octogit-git` (crate entière) | OK |
| `pnpm --dir <wt> test:js` sur 9 fichiers (FileStatusIcon, CommitDetail, WorkingChanges, ResetHardDialog, ConflictResolver, DiffView, DiffViewWorking, contrast, History) | OK 252/252 |
| `pnpm --dir <wt> e2e` sur stage-lines, working-changes, refs, reset, stash, contrast | OK 105/105 |
| Contre-épreuve (réponses du pont mutées : `untracked` vers `added`, etc.) sur les trois e2e signalés sans rouge probant | PASS en réel, FAIL en muté sur les trois |
| Captures : fichier non suivi dans WorkingChanges et DiffView (mode travail), 3 tailles | OK : ? 16×16, `title` « Untracked » |

## Critères d'acceptation
Tous couverts : explorer-l-historique CA-24 et CA-42 (→ : décision de l'humain, après la revue 1), preparer-un-commit CA-3 et CA-31, revenir-en-arriere CA-13, resoudre-les-conflits CA-1, choisir-l-apparence CA-18.

## Suivi de la revue précédente
Problèmes 1 et 2 : levés (`ChangeStatus::Untracked` au cœur, à la vue et aux bindings ; casts retirés ; e2e sur un vrai fichier non suivi). Usages de `Added` relus : `reset.rs:108`, `App.svelte:404` et `:1227`, `DiffView.svelte:427/448`, compte WIP.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `README.md:57` | La ligne dit encore « Unstaged · n (modifiés, supprimés, non suivis comptés comme ajoutés) ». Un fichier non suivi a maintenant son propre statut, ? « Untracked ». | Écrire « modifiés, supprimés, non suivis » sans « comptés comme ajoutés ». |

## Pour l'humain
- **pour information** : un fichier ajouté avec intention d'ajout (`git add -N`) garde le statut « Added ». Son Discard affiche désormais « The unstaged changes of … will be lost. », au lieu de « … will be deleted. ». Le nouveau texte décrit mieux ce que fait le cœur, qui restaure le fichier sans le supprimer. Aucune spec ne traite ce cas.
