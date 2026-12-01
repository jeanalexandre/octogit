# Story S-99 : couleurs d'action du rebase interactif

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-99-couleurs-action-rebase-interactif.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-99 (tranche valeur 22) : « Couleurs d'action du rebase interactif : token `rebase-squash` (quatre valeurs, 4,5:1) ; couleur de l'action sur le sélecteur et une barre de 3 px de chaque ligne de `RebaseTodoList` et de chaque commit de « Before », suivie au changement d'action, au déplacement et au Reset ; jamais la couleur seule »
- Critères couverts : `specs/nettoyer-une-branche.md` CA-20 ; `specs/choisir-l-apparence.md` CA-26 (ajoutés le 30/11/2026, specs validées le 30/11/2026)
- Jobs servis : J-7, J-15
- Revue renforcée : non

## Objectif
Donner à chaque action du rebase interactif sa couleur (sélecteur et barre de 3 px sur chaque ligne de `RebaseTodoList` et chaque commit de « Before »), avec le nouveau token `rebase-squash` dans les quatre combinaisons thème × palette.

## Critères d'acceptation
- **nettoyer-une-branche CA-20** (ajouté le 30/11/2026) : Étant donné `InteractiveRebase`, alors chaque ligne de `RebaseTodoList` porte la couleur de son action sur le texte et le contour de son sélecteur d'action, et sur une barre de 3 px de large au bord gauche de la ligne : pick, sélecteur en `ink` et aucune barre ; reword, `link` ; squash, `rebase-squash` ; fixup, sélecteur en `rebase-squash` et barre en `rebase-squash` à 50 % d'opacité ; drop, `danger`. La bande de lane de la ligne garde la couleur de sa lane, quelle que soit l'action. Chaque commit de la colonne « Before » de l'aperçu porte la même barre que sa ligne. Quand je change l'action d'une ligne (menu ou p r s f d), alors la couleur de son sélecteur, sa barre et celle de son commit dans « Before » changent sans autre geste ; après un déplacement (CA-6) ou un Reset (CA-10), chaque commit de « Before » garde la barre de l'action de sa ligne. L'action reste lisible sans la couleur : libellé de l'action dans le sélecteur, indentation de squash et fixup, résumé barré de drop (CA-4). Les valeurs des tokens et leur contraste relèvent de `specs/choisir-l-apparence.md` (décision de l'humain du 30/11/2026).
- **choisir-l-apparence CA-26** (ajouté le 30/11/2026) : Étant donné chacune des quatre combinaisons, alors le token `rebase-squash` vaut `#c084fc` en Neon sombre, `#7e22ce` en Neon clair, `#d8b4fe` en Kraken sombre et `#7e22ce` en Kraken clair, et il atteint un contraste de 4,5:1 sur `surface`, `surface-raised` et `selection` de la même combinaison ; quand je change de thème ou de palette, sa valeur change immédiatement, comme les autres tokens (CA-6).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust sans objet (aucun code Rust)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : CSS natif, styles propres à chaque composant Svelte, couleurs seulement par les tokens ; composants au nom exact de `ux.md` ; interface en anglais ; texte ≥ 12 px ; jamais d'information portée par la couleur seule ; WCAG AA (4,5:1 texte) dans les quatre combinaisons ; tout au clavier, focus visible.

## Contexte technique
- `ux/tokens.md` : ligne `rebase-squash` (`#c084fc` Neon sombre, `#7e22ce` Neon clair, `#d8b4fe` Kraken sombre, `#7e22ce` Kraken clair) et puce « Couleurs d'action du rebase interactif » (pick `ink`, reword `link`, squash et fixup `rebase-squash` avec barre de fixup à 50 %, drop `danger`). `ux/ecrans/interactive-rebase.md`, puce « Couleurs d'action » ; maquette `ux/maquettes/interactive-rebase.html`, section 1 « Composing the rebase » (repère visuel).
- `src/lib/styles/tokens.css` : ajouter `--rebase-squash` dans les quatre blocs (Neon sombre l. ~14, Neon clair ~40, Kraken sombre ~65, Kraken clair ~90), comme `--link` et `--danger`. Pas de lueur ni autre token.
- `src/lib/components/RebaseTodoList.svelte` : `<li class="row" ...>` a déjà `border-left: 3px solid var(--lane-1)` : c'est la bande de lane, à laisser intacte ; la barre d'action est une seconde barre de 3 px au bord gauche (pseudo-élément, élément ou ombre intérieure, au choix de `dev`, sans écraser la bande de lane ni décaler le contenu entre actions). `<select class="action">` (l. ~137) : texte et contour (`border`) à la couleur de l'action, pick en `ink`. L'action de la ligne est `line.action` (`pick | reword | squash | fixup | drop`, `REBASE_ACTIONS` de `src/lib/rebasePlan.ts`). Exposer l'action en attribut de données (ex. `data-action`) pour les styles et les tests. Indentation (`data-indented`), résumé barré de drop et libellé du sélecteur existent déjà : ne pas y toucher.
- `src/lib/screens/InteractiveRebase.svelte` : colonne « Before » de l'aperçu, `{#each [view.before, view.after] ...}` puis `<li>` avec `border-left: 3px solid var(--lane-1)` (l. ~140 et ~358). Seule la colonne « Before » reçoit la barre d'action ; « After » n'en reçoit pas. Le `<li>` de « Before » doit connaître l'action de sa ligne.
- `src/lib/rebasePlan.ts` : `preview(commits, plan, baseShort)` (l. ~182-198) construit `before.items` depuis `commits` d'origine (`{ id, summary, initials }`) : il n'a pas l'action. Y ajouter l'action de la ligne du plan de même `id`, de sorte que « Before » suive le changement d'action, le déplacement (CA-6) et le Reset (CA-10) ; `PreviewItem` (type autour de la l. 177) à étendre sans casser « After ». Tests existants : `src/lib/rebasePlan.test.ts` s'il existe, `src/lib/screens/InteractiveRebase.test.ts`.
- Contraste : `src/lib/styles/contrast.test.ts` (l. 79 et 132 : listes de tokens vérifiés sur `surface`, etc.) et `src/lib/styles/tokens.test.ts` (valeurs des tokens) : y ajouter `rebase-squash` ; `e2e/contrast.spec.ts` mesure des couleurs d'éléments réels dans les quatre combinaisons ; `e2e/interactive-rebase.spec.ts` couvre l'écran.
- Pas de dépendance à `stack.md` au-delà de l'Outillage ci-dessus. Aucun contrat Tauri, aucun Rust.

## Interface à vérifier
- **Écrans et états** : `InteractiveRebase`, composition : une ligne dans chacune des cinq actions (pick sans barre, reword `link`, squash `rebase-squash`, fixup barre à 50 %, drop `danger` et résumé barré) ; sélecteur coloré (texte et contour) ; bande de lane intacte à gauche de la barre ; colonne « Before » avec la même barre que chaque ligne, après changement d'action (menu et touches p r s f d), après Alt+↑ ↓, après Reset ; ligne sélectionnée (fond `selection`, contraste de `rebase-squash`) ; Neon et Kraken, sombre et clair ; Halo coché et décoché.
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] choisir-l-apparence CA-26 → `tokens.test.ts` : `--rebase-squash` vaut `#c084fc`, `#7e22ce`, `#d8b4fe`, `#7e22ce` dans les quatre combinaisons ; `contrast.test.ts` : 4,5:1 sur `surface`, `surface-raised` et `selection` dans chacune ; e2e `contrast.spec.ts` : la couleur calculée d'un sélecteur squash change au changement de thème et de palette
- [ ] nettoyer-une-branche CA-20 (couleurs des lignes) → `RebaseTodoList` test unitaire (ou `InteractiveRebase.test.ts`) : pour chaque action, couleur du sélecteur (texte et contour) et barre de 3 px : pick `ink` sans barre, reword `link`, squash `rebase-squash`, fixup sélecteur `rebase-squash` et barre à 50 %, drop `danger` ; la bande de lane garde sa couleur
- [ ] nettoyer-une-branche CA-20 (suivi) → `rebasePlan` test et `InteractiveRebase.test.ts` : `preview().before.items` porte l'action de la ligne ; un changement d'action (menu et touche), un déplacement et un Reset mettent à jour la barre du commit de « Before » ; « After » sans barre
- [ ] nettoyer-une-branche CA-20 (jamais la couleur seule) → test : libellé de l'action dans le sélecteur, indentation de squash et fixup, résumé barré de drop restent présents
- [ ] nettoyer-une-branche CA-20 → e2e `interactive-rebase.spec.ts` : couleurs réelles (barre de 3 px, sélecteur, « Before ») pour les cinq actions, suivi après p r s f d, Alt+↑ ↓ et Reset

## Hors périmètre
- Valeurs des autres tokens, ou toute couleur nouvelle autre que `rebase-squash`.
- Comportement du rebase : actions, raccourcis, messages, aperçu « After », alerte « déjà poussé », Start rebase, `Toast`, conflits.
- Bande de lane des lignes (reste `--lane-1`), colonne « After », `RefContextMenu`, `History`.
- Clic droit sans menu de la vue web (S-100), `ux.md`, `stack.md`, `ux/`, specs, crates Rust, `bindings.ts`.

## Documentation à mettre à jour
- `README.md` : section sur `InteractiveRebase` (et la ligne des tokens / contraste, `src/lib/styles/contrast.test.ts`) : couleur d'action du sélecteur et barre de 3 px par ligne et par commit de « Before », token `rebase-squash`. La section `Toolbar` et le rattrapage Halo (S-93) ne sont pas de cette story.
- Rattrapage : vérifier au passage que le README ne garde aucun texte contraire à l'état livré dans ces sections. `.env.example` : aucune (variables inchangées).

## Worktree
- Chemin : /Users/jaja/Dev/Perso/octogit-wt/S-99
- Branche : story/S-99, base : main (e142666)
- Fichier d'environnement local : .env.local (créneau 2 : OCTOGIT_PORT=1422, OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-99/.dev-data/slot-2)
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, jamais `cd`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/interactive-rebase.spec.ts`, `pnpm e2e e2e/contrast.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : tests, lint, build, e2e liés (108) verts ; rouge non constaté sur plusieurs tests (code avant test) | — |
| 1 | reviewer | revue 1, aucun bloquant ni mineur ; captures non vues à l'œil | validé |
| fin | story-runner | run de fin : `pnpm e2e` vert (exit 0) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié) | — |

### Décisions de l'humain
- Après la revue 1 : point « à décider » du reviewer (coup d'œil visuel 1280×720, Kraken clair, Halo coché) : pris en compte (pour information), pas de code à changer.
