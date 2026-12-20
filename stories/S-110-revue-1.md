**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/screens/Welcome.test.ts` | ✅ 35 passés |
| `pnpm test:js src/App.test.ts` | ✅ 18 passés |
| `pnpm test:rs -p octogit-platform` | ✅ 28 passés |
| `pnpm e2e e2e/git-absent-windows-linux.spec.ts` | ✅ 8 passés (Windows et Linux simulés) |
| Captures Playwright hors dépôt (script `shots.mjs`) : Windows et Linux simulés, états `missing`, `waiting` et `refused`, à 1500×900 et 1280×720 | ✅ 12 captures. J'ai ouvert celle de Windows en état `refused` à 1280×720 et lu le texte des 12 : conformes. |

Après les captures, aucun processus vite ni bridge ne tourne encore, et `git status` n'a pas bougé.

## Critères d'acceptation
Plusieurs tests n'ont pas de rouge constaté (écrits après le code). Je les ai jugés un par un : chacun vérifie une valeur exacte, qui serait fausse avec les textes ou l'adresse macOS.

| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| demarrer-un-depot CA-27 | couvert | Rust : `demarrer_un_depot_ca_27_*` (`crates/platform/src/lib.rs`). `Welcome.test.ts` : un seul bouton, aucun mot d'un autre système, Recent absent. `App.test.ts` : rien ne s'ouvre au rendu, Ctrl+O, Ctrl+Maj+C et Ctrl+, sans effet (l. 143-145, existants). e2e CA-27 avec dernier dépôt présent. `launch_state_with_git` est inchangé et ses tests existants restent verts. |
| demarrer-un-depot CA-28 | couvert | Rust : `ca_28_each_call_opens_the_page…` (deux appels, même adresse, rien d'autre). `App.test.ts` : attente affichée, second clic. e2e : `openedPages()` donne `[address, address]`. |
| demarrer-un-depot CA-29 | couvert | Rust : registre machine puis utilisateur, `%…%` développés, `git` apparu dans le nouveau `PATH` trouvé à chaque appel. `App.test.ts` : « Check again ». e2e : reprise en moins de 5 s, vers `History` ou vers `Welcome` sans dépôt. |
| demarrer-un-depot CA-30 | couvert | Rust : `ca_30_a_refused_opening…`. `Welcome.test.ts` et `App.test.ts` : message brut, adresse, Copy appelle `copyGitInstallAddress`. e2e : `__octogitClipboard` vaut l'adresse, puis reprise. Les deux fichiers de tests sont verts. |
| demarrer-un-depot CA-31 | couvert | Rust : `ca_31_with_git_installed_only_git_version_runs`. Tests existants de CA-25 verts. |
| Non-régression macOS (CA-20 à CA-25) | couvert | Tests existants de `Welcome.test.ts` et `App.test.ts` verts sans modification. `e2e/git-absent.spec.ts` n'est pas modifié. |

Le câblage `git_available()` vers `registry_path_in` n'est pas exécuté par un test (il n'y a pas de Windows ici). Je l'ai lu : il est correct. Chaque pièce est testée séparément. Le test de bindings vérifie la présence des deux commandes, et la régénération à l'identique est son vrai garde-fou.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| Welcome · Windows et Linux · Git absent · 1500×900 | conforme | — |
| Welcome · Windows et Linux · attente (clic, puis second clic) · 1500×900 | conforme | — |
| Welcome · Windows et Linux · installation impossible · 1500×900 | conforme | — |
| Welcome · Windows et Linux · Git absent · 1280×720 | conforme | — |
| Welcome · Windows et Linux · attente · 1280×720 | conforme | — |
| Welcome · Windows et Linux · installation impossible · 1280×720 | conforme | — |

Aucun écran Windows ou Linux n'a de maquette (`ux.md` le dit). Les textes sont ceux de `ux/ecrans/welcome.md` : « Git not found », « Git is required. It is not installed on this system. » et les deux libellés de bouton. Aucune mention de Mac, Apple, Command Line Tools, `xcode-select` ni de l'autre système. Rien ne déborde ni ne se chevauche, la disposition est celle de l'état macOS, et les boutons et icônes sont les mêmes.

## Problèmes
Aucun bloquant ni mineur.

## Pour l'humain
- **à décider** : sous Windows, seule la détection de Git relit le `PATH` dans le registre, comme la fiche le prévoit. Les opérations de Git d'Octogit après la reprise (fetch, commit, stage, etc.) lancent `git` avec le `PATH` du processus, qui ne contient pas Git tant qu'Octogit n'est pas relancé. Le test manuel Windows de la fiche (« reprise seule sans rouvrir de terminal ») peut donc voir `History` s'afficher, puis les actions échouer. À trancher : faire passer ce `PATH` relu aux lancements de `git`, ou accepter la relance d'Octogit après l'installation.
- **pour information** : le message du refus, « Failed to launch xdg-open… », vient de mon test. Le vrai texte renvoyé par le plugin `opener` sous Windows et Linux n'est vu que lors du test manuel.
