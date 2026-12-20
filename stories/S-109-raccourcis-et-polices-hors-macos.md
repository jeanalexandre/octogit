# Story S-109 : Raccourcis et polices hors macOS

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-109-raccourcis-et-polices-hors-macos.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-109 (tranche valeur 28)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-3 (partie gestes : raccourcis et polices)
- Jobs servis : J-19
- Revue renforcée : non

## Objectif
Sous Windows et Linux, Ctrl remplace Cmd sur tous les raccourcis et leurs libellés (infobulles, barre d'aide, menus), et l'interface utilise la police d'interface et une police à chasse fixe du système ; aucun changement sous macOS.

## Critères d'acceptation
- **specs/distribuer-et-mettre-a-jour CA-3** : Étant donné Octogit installé depuis la release sur chacun des trois systèmes, alors les parcours de bout en bout des autres specs de `specs/` passent sur chaque système, avec les mêmes écrans et les mêmes gestes, sauf les écarts propres à un système fixés par ces specs.

Périmètre de cette story dans CA-3 (du plan) : les gestes. `ux.md` principe 5 : « Sous Windows et Linux, Ctrl remplace Cmd partout (Ctrl+F, Ctrl+Entrée, Ctrl+O, Ctrl+Maj+C, Ctrl+,) ; les textes de `ux.md` et de `ux/ecrans/` citent Cmd, lu Ctrl sur ces systèmes (décision de l'humain, 18/12/2026) ». `ux.md` Direction visuelle : « Sous Windows et Linux (18/12/2026) : la police d'interface du système et une police à chasse fixe du système, mêmes tailles (13 px, messages de commit 14 px, 12 px à chasse fixe), aucun fichier de police livré ; les colonnes de `History` doivent tenir avec chacune. » Profils, clés SSH, trousseau : S-108. CA-3 n'a pas de test automatique sous Windows et Ubuntu : vérification manuelle (`stack.md`, « Exigences avant de clore une story »).

## Outillage
- Tests ciblés : `pnpm test:js <fichier> [-t <nom>]` ; `pnpm test:rs -p <crate> [<filtre>]` ; `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` pour l'interface seule sur `http://localhost:1420` ; `pnpm tauri dev` (données dans `OCTOGIT_DATA_DIR`, par défaut `.dev-data/`)
- Fichiers générés : aucun attendu (`src/lib/bindings.ts` seulement si un contrat de commande change : aucun prévu)
- Tokens de style : `src/lib/styles/tokens.css` (couleurs seulement, écrit à partir de `ux/tokens.md`) ; les polices vont dans `src/app.css`
- Conventions : CSS natif, sans framework, styles propres à chaque composant Svelte ; `camelCase` en TypeScript, composants en `PascalCase` ; interface utilisateur et noms d'interface en anglais ; aucune dépendance nouvelle ; aucun fichier de police livré ; jamais d'appel réel à GitHub ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell

## Contexte technique
- Systèmes (`stack.md`) : macOS 13 puces Apple, Windows 10 22H2+ x64 (WebView2), Ubuntu 22.04+ x64 (WebKitGTK). Les e2e ne tournent que sur macOS, dans Chromium ; sous Windows et Ubuntu, vérification manuelle.
- Aucun code ne détecte le système aujourd'hui côté interface. Ajouter un petit module `src/lib/` (par exemple `modifier.ts`) : détection du système par `navigator` (aucune dépendance, aucune commande Tauri nouvelle), remplaçable dans les tests ; il fournit la touche de commande (`event.metaKey` sous macOS, `event.ctrlKey` ailleurs) et les libellés (`⌘` / `Ctrl+`, `⌘↵` / `Ctrl+↵`, `⌘⇧C` / `Ctrl+Maj+C` rendu `Ctrl+Shift+C` en interface anglaise). macOS garde exactement ses libellés et ses gestes actuels (`Meta+…` des e2e inchangés).
- Gestes à porter (`git grep -n "metaKey\|⌘\|Meta+" -- src`) :
  - `src/App.svelte` `onkeydown` (~l. 2447 : Cmd+, Cmd+O Cmd+Maj+C) et commentaires/libellés voisins ;
  - `src/lib/screens/History.svelte` (~l. 562 : Cmd+F ; ~l. 568 : le test `ctrlKey || metaKey` qui écarte les flèches avec modificateur reste valable) ;
  - `src/lib/components/SearchBox.svelte` (`aria-keyshortcuts="Meta+F"` → `Control+F` hors macOS ; `<kbd>⌘F</kbd>`) ;
  - `src/lib/components/WorkingChanges.svelte` (~l. 172 Cmd+Entrée ; `<kbd>⌘↵</kbd>`) ;
  - `src/lib/components/CommitDetail.svelte` (~l. 204 Cmd+Entrée Amend ; `<kbd>⌘↵</kbd>`) ;
  - `src/lib/screens/Welcome.svelte` (`<kbd>⌘O</kbd>`, `⌘⇧C`, `⌘,`) ;
  - `src/lib/screens/ProfileSettings.svelte` (~l. 265 : Alt+↑ / Alt+↓, inchangé, ne pas toucher) ; `src/lib/components/RebaseTodoList.svelte` (~l. 96 : garde de modificateurs, à relire seulement).
  - Infobulles (`title`, noms accessibles) qui citent Cmd : à chercher par `git grep -n "Cmd\|⌘" -- 'src/**/*.svelte'` et à passer par le même module. Menus : aucun menu natif avec accélérateur dans `src-tauri/src` (seul `popup_edit_menu`) ; « About Octogit » arrive en S-112.
- Polices : `src/app.css` (`font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`) et une quinzaine de déclarations `ui-monospace, "SF Mono", monospace` (composants et écrans : CloneDialog, CommitDetail, CommitGraph, ConflictPane, DropStashDialog, ErrorDetails, ForcePushDialog, IdentityMismatch (`SFMono-Regular, Menlo`), MatchingRuleList, OperationBanner, ProfileForm, RebaseTodoList, RefContextMenu, RepoPicker, ResetHardDialog, Toast, WorkingChanges, ConflictResolver, DiffView, InteractiveRebase, ProfileSettings, Welcome). Remplacer par deux variables CSS posées sur la racine dans `src/app.css` (par exemple `--font-ui` et `--font-mono`) : interface `-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", sans-serif` ; chasse fixe `ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace` (`ui-monospace` n'existe pas sous WebView2 ni WebKitGTK : sans repli `Consolas` / `DejaVu`, Windows et Linux tomberaient sur la police par défaut). Sous macOS, la première police résolue reste SF Pro et SF Mono : rendu identique. Tailles inchangées. Calcul de largeur : si un composant mesure du texte à chasse fixe en dur (`CommitGraph`, `columnWidths.ts`), vérifier qu'il n'y suppose pas la largeur de SF Mono.
- Écrans et composants de `ux.md` concernés : `Welcome` (`ux/ecrans/welcome.md` : Open folder… Cmd+O, Clone… Cmd+Maj+C, Profiles Cmd+,), `ProfileSettings` (`ux/ecrans/profile-settings.md` : accès Cmd+,), `History` (`ux/ecrans/history.md` : `SearchBox` Cmd+F, `WorkingChanges` et `CommitDetail` Cmd+Entrée, boutons désactivés par l'identité). Pas de maquette (`ux/maquettes/`) à suivre. Direction visuelle de `ux.md` : section « Police » citée plus haut.
- Tests existants à garder verts sous macOS : `src/App.test.ts`, `src/lib/components/WorkingChanges.test.ts`, `CommitDetail.test.ts`, `src/lib/screens/Welcome.test.ts`, `History.test.ts`, et les e2e (`e2e/*.spec.ts` appuient sur `Meta+…`, ne pas les modifier).
- Fiches des stories dont S-109 dépend (S-108) : elle ne crée rien que S-109 utilise (portage Rust du crate `platform`). Points « reporter vers S-109 » dans les fiches existantes : aucun.

## Interface à vérifier
- **Écrans et états** : `Welcome` (dépôts récents, libellés `Open folder…`, `Clone…`, `Profiles` avec leur raccourci) ; `History` (`SearchBox` vide avec son raccourci, `WorkingChanges` et `CommitDetail` en mode Amend, bouton Commit et sa mention Ctrl+Entrée) ; `ProfileSettings` (police à chasse fixe des champs de clé et de chemin). Chaque état avec les raccourcis Ctrl (système simulé hors macOS) et avec Cmd (macOS)
- **Tailles d'écran** : 1500×900 (portable, au bureau) ; 1920×1080 (second écran, à la maison) ; les colonnes de `History` doivent tenir avec chaque police
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`) ; le rendu réel de Segoe UI, Consolas, Ubuntu et DejaVu se vérifie à la main sous Windows et Ubuntu (ci-dessous)

## Tests à écrire d'abord
- [ ] distribuer-et-mettre-a-jour CA-3 (gestes) → test Vitest du module de détection : par système injecté (macOS, Windows, Linux), touche de commande et libellés (`⌘F` / `Ctrl+F`, `⌘↵` / `Ctrl+↵`, `⌘O`, `⌘,`, `⌘⇧C` / `Ctrl+Shift+C`), `aria-keyshortcuts` (`Meta+F` / `Control+F`)
- [ ] distribuer-et-mettre-a-jour CA-3 (gestes) → tests Vitest des composants sous système simulé Windows ou Linux : Ctrl+, Ctrl+O, Ctrl+Maj+C (`App`) ; Ctrl+F (`History`) ; Ctrl+Entrée dans Summary et Description (`WorkingChanges`, `CommitDetail`) ; libellés `kbd` de `Welcome`, `SearchBox`, `WorkingChanges`, `CommitDetail` ; Cmd seul sans effet sous Windows et Linux, Ctrl seul sans effet sous macOS ; Git absent : Ctrl+O, Ctrl+Maj+C et Ctrl+, sans effet comme Cmd (`specs/demarrer-un-depot.md` CA-20)
- [ ] distribuer-et-mettre-a-jour CA-3 (polices) → test (Vitest ou vérification de fichiers) : `src/app.css` définit `--font-ui` et `--font-mono` avec leurs replis par système, et plus aucune déclaration `font-family` écrite en dur avec `"SF Mono"` dans `src/` hors de cette définition
- [ ] distribuer-et-mettre-a-jour CA-3 (non-régression macOS) → `pnpm test` et l'ensemble des e2e touchant un raccourci restent verts sans modification (`pnpm e2e e2e/search.spec.ts`, `e2e/commit.spec.ts`, `e2e/git-absent.spec.ts`, `e2e/clone.spec.ts`, `e2e/open-repository.spec.ts`, `e2e/keyboard.spec.ts`)

## Hors périmètre
- Alt+↑ / Alt+↓, Échap, Entrée, Tab et flèches : identiques sur les trois systèmes, ne pas les toucher. Aucun nouveau raccourci.
- Menu natif et « About Octogit » (S-112), menu d'édition natif (S-108), état « Git not found » propre à Windows et Linux (S-110), installateurs et release (S-111).
- Aucun fichier de police livré, aucune dépendance nouvelle (pas de `@tauri-apps/plugin-os`), aucun contrat de commande Tauri nouveau, aucune modification de `ux.md`, de `stack.md` ni de `ux/tokens.md`.
- Ne pas modifier les e2e ni les faire tourner sous Windows ou Ubuntu (`stack.md`).
- Pas de réglage utilisateur pour choisir les touches ou les polices.

## Documentation à mettre à jour
- README : sections qui citent Cmd (« Ouvrir un dépôt », « Clavier et contraste », « Profils », et les lignes Cmd+Entrée, Cmd+F, Cmd+, du reste du fichier) : ajouter une mention unique « Sous Windows et Linux, Ctrl remplace Cmd partout » plutôt que de dupliquer chaque raccourci ; « Clavier et contraste » : police d'interface et police à chasse fixe du système sous Windows et Linux.
- `.env.example` : aucune.
- Rattrapage : à la fin de S-108, le README parlera des trois systèmes ; vérifier que la phrase d'introduction et les prérequis le disent encore, et corriger sinon.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par `pnpm e2e <fichier>`
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Vérification manuelle, par l'humain ou un collègue, sous Windows x64 et Ubuntu x64 (hors `pnpm`, `stack.md`) : `pnpm tauri dev` ou un build ; Ctrl+O, Ctrl+Maj+C, Ctrl+, depuis `Welcome` ; Ctrl+F dans `History` ; Ctrl+Entrée dans Summary et Description ; libellés Ctrl dans les `kbd` et infobulles, aucun `⌘` visible ; police d'interface et police à chasse fixe du système ; colonnes de `History` qui tiennent à 1500 px avec chacune. Vérification sous macOS : rien ne change (Cmd, SF Pro, SF Mono)
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `b5e1a9a`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : tests, lint, lint:rs, format, build, 91 e2e liés verts ; écarts : `src/test-setup.ts` force macOS (jsdom se présente Linux), `commandKey` exige l'absence de la touche de l'autre système | — |
| 1 | reviewer | `stories/S-109-revue-1.md` : aucun bloquant ni mineur ; contre-épreuve sur les tests sans rouge constaté (15 échecs sous mutation) | validé |
| fin | story-runner | `pnpm e2e` : 827 passés, 2 échecs `wip-node.spec.ts` CA-39 ; relance du fichier : 1 échec d'un autre viewport, puis 16/16 verts. Instable préexistant (test non modifié, le diff ne touche que la police de `.sha` dans `CommitGraph`). `pnpm audit:deps` non lancé (aucun verrou changé) | — |

## Décisions de l'humain

### Après la revue 1
- Point « pour information » (vérification manuelle Windows et Ubuntu) : pris en compte (pour information), reporté dans `notes-production.md`.
