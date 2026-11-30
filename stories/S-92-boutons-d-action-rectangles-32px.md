# Story S-92 : boutons d'action de la `Toolbar` en rectangles de 32 px de haut

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-92-boutons-d-action-rectangles-32px.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-92 (tranche valeur 21) : « Évolution de S-78, S-80, S-48 et S-75 : les cinq boutons d'action de la ligne 2 de la `Toolbar` (Fetch / Pull, Push, Branch, Stash, Pop) passent de carrés de 56 px à rectangles de 32 px de haut, la hauteur de `SearchBox` (la ligne 2 n'est pas plus haute que `SearchBox`) : icône de 16 px devant un libellé de 12 px sur une seule ligne, 10 px de marge intérieure de chaque côté ; chevron de Fetch / Pull à droite du libellé ; point `danger` de Push bloqué au coin haut droit ; lueur Halo (8 px, 60 %) autour du bouton ; contraste du libellé de 12 px (4,5:1) et de l'icône de 16 px (3:1) dans les quatre combinaisons, bouton désactivé exempté. Aucun changement de comportement »
- Critères couverts : `specs/synchroniser.md` CA-1, CA-26, CA-27 ; `specs/preparer-un-commit.md` CA-32 ; `specs/choisir-l-apparence.md` CA-8, CA-15, CA-17, CA-20, CA-21, CA-24 (toutes évolutions du 30/11/2026, specs validées le 30/11/2026)
- Jobs servis : J-3, J-2, J-15
- Revue renforcée : non

## Objectif
Faire passer les cinq boutons d'action de la ligne 2 de la `Toolbar` de carrés de 56 px à rectangles de 32 px de haut (icône de 16 px devant un libellé de 12 px, une seule ligne), sans changer leur comportement.

## Critères d'acceptation
- **synchroniser CA-1** (modifié le 30/11/2026) : Étant donné `History` au premier lancement, alors `SyncButton` affiche le libellé « Fetch » (action par défaut Fetch All) et un chevron à droite du libellé ; un clic sur le bouton, hors du chevron, lance l'action par défaut.
- **synchroniser CA-26** (modifié le 30/11/2026) : Étant donné `History`, alors `SyncButton` puis `PushButton` ouvrent le groupe de boutons de la ligne 2 de la `Toolbar` ; chacun est un rectangle de 32 px de haut, la hauteur de `SearchBox`, avec une icône de 16 px devant son libellé de 12 px, sur une seule ligne, et 10 px de marge intérieure de chaque côté. La ligne 2 n'est pas plus haute que `SearchBox`. En thème sombre avec Halo, une lueur d'au moins 8 px à 60 % d'opacité entoure chacun des deux boutons.
- **synchroniser CA-27** (modifié le 30/11/2026) : Étant donné `PushButton` à l'état bloqué par l'identité (`specs/proteger-l-identite.md`, CA-19, CA-20), alors il est désactivé, garde le libellé « Push » et porte un point de couleur `danger` sur son coin haut droit ; un clic ne pousse rien.
- **preparer-un-commit CA-32** (modifié le 30/11/2026) : Étant donné `History`, alors la ligne 2 de la `Toolbar` porte le groupe de boutons d'action dans l'ordre Fetch, Push, Branch, Stash, Pop ; Stash et Pop ont l'aspect des boutons d'action (`specs/synchroniser.md`, CA-26) : chacun est un rectangle de 32 px de haut, la hauteur de `SearchBox`, avec une icône de 16 px devant son libellé de 12 px, « Stash » ou « Pop », sur une seule ligne, et 10 px de marge intérieure de chaque côté. La ligne 2 n'est pas plus haute que `SearchBox`. En thème sombre avec Halo, une lueur d'au moins 8 px à 60 % d'opacité entoure chacun des deux boutons.
- **choisir-l-apparence CA-8** (modifié le 30/11/2026) : Étant donné le thème sombre et Halo coché, alors les étiquettes de branche pleines, les cinq boutons d'action de la `Toolbar` (Fetch / Pull, Push, Branch, Stash, Pop), les autres boutons d'action `brand` et `danger`, le focus, ainsi que les éléments du graphe listés par `specs/explorer-l-historique.md` CA-41 (lanes, nœuds dont WIP et stash, lignes de commit, colonne des refs, ligne sélectionnée, trait du WIP) portent une lueur ; Halo décoché, aucune lueur n'est affichée.
- **choisir-l-apparence CA-15** (modifié le 30/11/2026) : Étant donné un bouton à libellé, sur tout écran, les cinq boutons d'action de la `Toolbar` compris (Commit, Resolve, Abort, Hard reset, Fetch / Pull, Push, Branch, Stash, Pop, etc.), alors une icône au trait de 16 px, sans remplissage, précède le libellé, et le libellé reste affiché en texte.
- **choisir-l-apparence CA-17** (modifié le 30/11/2026) : Étant donné le thème sombre et Halo coché, dans chacune des deux palettes, alors la lueur de chaque bouton d'action `brand` et `danger` hors `Toolbar`, et celle du focus d'un bouton, s'étend sur au moins 8 px autour du bouton, avec une opacité d'au moins 60 % à son départ ; pour les cinq boutons d'action de la `Toolbar`, la lueur, de même étendue et de même opacité, entoure le rectangle de 32 px de haut du bouton (Fetch / Pull et Push : `specs/synchroniser.md` CA-26 ; Stash et Pop : `specs/preparer-un-commit.md` CA-32 ; Branch : CA-24).
- **choisir-l-apparence CA-20** (modifié le 30/11/2026) : Étant donné les cinq boutons d'action de la `Toolbar`, alors l'icône de chacun est au trait de 1,8 px, sans remplissage, et placée devant son libellé affiché en texte, sur une seule ligne. Étant donné `ThemeSwitch` et la loupe de `SearchBox`, alors leurs icônes ont le même trait, sans remplissage, sans libellé à côté.
- **choisir-l-apparence CA-21** (modifié le 30/11/2026) : Étant donné chacune des quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non, alors le libellé de 12 px de chacun des cinq boutons d'action actifs de la `Toolbar` atteint un contraste de 4,5:1 sur le fond du bouton et son icône de 16 px 3:1 ; un bouton d'action désactivé est exempté de ces deux seuils, sa raison étant donnée en infobulle ; le point `danger` de Push bloqué atteint 3:1 sur le fond du bouton ; les trois icônes de `ThemeSwitch` (l'icône active sur son fond plein comprise) et la loupe de `SearchBox` atteignent 3:1 sur leur fond.
- **choisir-l-apparence CA-24** (modifié le 30/11/2026) : Étant donné `History`, alors le bouton Branch du groupe de la ligne 2 de la `Toolbar` est un rectangle de 32 px de haut, la hauteur de `SearchBox`, avec une icône de 16 px devant son libellé « Branch » de 12 px, sur une seule ligne, et 10 px de marge intérieure de chaque côté. En thème sombre avec Halo, une lueur d'au moins 8 px à 60 % d'opacité entoure ce bouton.

## Décisions de l'humain
Aucune question à confirmer : la story ne change que la forme, les specs et `ux.md` du 30/11/2026 tranchent tout.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust sans objet (aucun code Rust)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; lueur par `--halo-brand`, `--halo-danger`, `--halo-focus`)
- Conventions : CSS natif, styles propres à chaque composant Svelte, aucune couleur nouvelle ; icônes Lucide (`@lucide/svelte/icons/<nom>`) au trait de 1,8 px, 16 px, sans remplissage ; composants au nom exact de `ux.md` ; raison d'un contrôle désactivé : `aria-disabled` (jamais `disabled`), infobulle `role="tooltip"` écrite à la main, au survol et au focus ; interface en anglais ; fenêtre minimale 1 280 × 720 ; texte ≥ 12 px sans exception (plus de libellé de 10 px) ; tout au clavier, focus visible.

## Contexte technique
- `ux.md` : « Direction visuelle » (boutons d'action de la `Toolbar` en rectangles de 32 px, lueur Halo 8 px à 60 % autour du bouton, icônes au trait de 1,8 px, 16 px) et « Contexte d'usage » (portable au bureau ~1 500 px, second écran à la maison). `ux/ecrans/communs.md`, ligne `Toolbar` (forme du 30/11/2026) : rectangle de 32 px de haut, la hauteur de `SearchBox` ; icône de 16 px devant le libellé de 12 px, une seule ligne, 10 px de marge de chaque côté, 6 px entre l'icône et le libellé ; chevron de Fetch / Pull à droite du libellé (ouvre le choix du défaut sans lancer l'action) ; en cours : indicateur à la place de l'icône, bouton désactivé ; bloqué : atténué, point `danger` sur le coin haut droit ; lueur autour du bouton. `ux/maquettes/history.html` (sections 1 et 9, mises à jour le 30/11/2026) sert de repère visuel.
- `src/lib/components/ActionSquare.svelte` : composant commun des cinq boutons, seul vrai point de changement. Aujourd'hui : `.square` en colonne, 56 × 56 px, rayon 7 px, `gap: 4px`, `.label` de 10 px au-dessus de `.icon` de 24 px, `LoaderCircle size={24}` pour `busy`, `.danger-dot` en `top: 3px; right: 3px`, `badge` snippet rendu hors du bouton. À refaire : `flex-direction: row`, `height: 32px`, largeur selon le contenu, padding horizontal 10 px, `gap: 6px`, icône avant libellé, libellé 12 px, icône et `LoaderCircle` à 16 px, coin haut droit du point `danger` à ajuster ; `box-shadow: var(--halo-brand)` et états désactivé / focus gardés. Renommer le composant ou ses classes (« square », `square-wrap`) est permis s'il reste partagé, mais `e2e/helpers.ts` et les sélecteurs des tests sont à suivre. Docstring et commentaires à mettre à jour (plus de « carré de 56 px »).
- `src/lib/components/SyncButton.svelte` : le chevron `ChevronDown` (`size={14}`, classe `.arrow`, 18 × 16 px, `position: absolute; right: 2px; bottom: 2px`, cible à part passée en snippet `badge`, `aria-label="Choose the default action"`, `aria-haspopup="menu"`) passe à droite du libellé, toujours une cible distincte du bouton principal (un clic dessus n'exécute pas l'action). Icônes `RefreshCw`, `ArrowDownToLine`, `GitPullRequestArrow` en `size={24}` à passer à 16. Menu `.menu` (`top: calc(100% + 4px)`) à garder sous le bouton. Docstring à corriger (ligne 10-11).
- `src/lib/components/PushButton.svelte` : `ArrowUpFromLine size={24}` à 16 ; `.wrap { width: 56px }` à retirer (largeur selon le contenu) ; la liste `.remotes` et `ForcePushDialog` gardent leur comportement, la liste s'ouvre toujours en dessous. Docstring ligne 8 à corriger.
- `src/lib/components/StashButtons.svelte` : icônes `Archive` et `ArchiveRestore` en `size={24}` à passer à 16.
- `src/lib/components/Toolbar.svelte` (~ligne 187) : bouton Branch (`ActionSquare`, icône en 24 px à passer à 16) ; ligne 2 de la `Toolbar` et `src/lib/screens/History.svelte` (`<header>`, ligne 2 : groupe centré des cinq boutons, `SearchBox` à droite) : vérifier que la ligne 2 ne dépasse pas la hauteur de `SearchBox` (32 px) et que les cinq boutons plus `SearchBox` tiennent à 1 280 px.
- Tests unitaires existants à adapter : `src/lib/components/Toolbar.test.ts` (l. 133-138 : Branch, icône `width="24"`), `PushButton.test.ts` (l. 33), `StashButtons.test.ts` (l. 37-41), `SyncButton.test.ts` (l. 6-27 : chevron, icône `width="24"`), `src/lib/screens/History.test.ts`, `OperationBlocked.test.ts` si leurs sélecteurs changent.
- e2e existants à adapter (sélecteurs et géométrie) : `e2e/toolbar.spec.ts` (test l. 80 : 56 × 56, libellé 10 px au-dessus de l'icône 24 px, centrage, `search.x >= geos[4].x + 56` ; test l. 139 : chevron « dans son coin bas droit » ; lueur l. 180), `e2e/contrast.spec.ts` (l. 337 : libellé 10 px, icône 24 px), `e2e/button-icons.spec.ts` (l. 73-89 : exemption des carrés, icône 24 px ; CA-15 couvre désormais aussi les cinq boutons), `e2e/appearance.spec.ts` (lueur), `e2e/helpers.ts` (sélecteurs `square`).
- Conséquences : S-75 a posé la lueur sur les boutons d'action, S-78 l'a migrée sur le carré, S-80 a posé le point `danger` et l'indicateur d'attente ; tous restent, seule la forme change.

## Interface à vérifier
- **Écrans et états** : `History`, ligne 2 de la `Toolbar` : cinq rectangles de 32 px centrés (Fetch / Pull avec chevron à droite du libellé, Push, Branch, Stash, Pop), `SearchBox` à droite, hauteur de la ligne 2 égale à celle de `SearchBox` ; Fetch puis Pull (libellé selon le défaut) ; chevron ouvert (menu sous le bouton) ; Push actif, Push désactivé (« Nothing to push. », atténué) et Push bloqué par l'identité (point `danger` au coin haut droit) ; Stash et Pop désactivés avec infobulle ; action en cours (indicateur à la place de l'icône) ; focus clavier visible ; Halo coché en thème sombre (lueur autour du rectangle) et décoché ; Neon et Kraken, sombre et clair (contraste du libellé de 12 px et de l'icône de 16 px).
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre : la ligne 2 doit tenir sans casser)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] synchroniser CA-1 → `SyncButton.test.ts` : chevron à droite du libellé (après lui dans le DOM, hors du bouton principal) ; clic hors chevron lance l'action, clic sur le chevron n'en lance aucune ; e2e `toolbar.spec.ts` : chevron à droite du libellé
- [ ] synchroniser CA-26 → e2e `toolbar.spec.ts` : Fetch et Push de 32 px de haut, icône de 16 px avant le libellé de 12 px sur une ligne (même ligne de base), marge de 10 px de chaque côté, ligne 2 pas plus haute que `SearchBox`, premiers du groupe, lueur de 8 px à 60 % en sombre avec Halo ; tests unitaires : icône `width="16"`
- [ ] synchroniser CA-27 → `PushButton.test.ts` et e2e : bloqué = `aria-disabled`, libellé « Push », point `danger` au coin haut droit du rectangle, un clic ne pousse rien
- [ ] preparer-un-commit CA-32 → `StashButtons.test.ts` + e2e `toolbar.spec.ts` : ordre Fetch, Push, Branch, Stash, Pop ; Stash et Pop de 32 px de haut, icône de 16 px avant le libellé de 12 px, ligne 2 pas plus haute que `SearchBox`, lueur
- [ ] choisir-l-apparence CA-8 → e2e `appearance.spec.ts` / `toolbar.spec.ts` : lueur sur les cinq boutons en sombre avec Halo, aucune lueur Halo décoché
- [ ] choisir-l-apparence CA-15 → e2e `button-icons.spec.ts` : les cinq boutons de la `Toolbar` ne sont plus exemptés, icône de 16 px devant le libellé
- [ ] choisir-l-apparence CA-17 → e2e `toolbar.spec.ts` / `appearance.spec.ts` : dans les deux palettes, lueur d'au moins 8 px à 60 % autour du rectangle de 32 px
- [ ] choisir-l-apparence CA-20 → e2e : icônes des cinq boutons au trait de 1,8 px, sans remplissage, devant le libellé, sur une seule ligne
- [ ] choisir-l-apparence CA-21 → e2e `contrast.spec.ts` : dans les quatre combinaisons × Halo coché ou non, libellé de 12 px 4,5:1 et icône de 16 px 3:1 des cinq boutons actifs, désactivés exemptés, point `danger` de Push bloqué 3:1
- [ ] choisir-l-apparence CA-24 → `Toolbar.test.ts` + e2e : Branch de 32 px de haut, icône de 16 px devant « Branch » de 12 px, marge de 10 px, lueur en sombre avec Halo

## Hors périmètre
- Tout comportement : actions, désactivations, raisons en infobulle, `Toast`, indicateur d'attente, ouverture du menu du chevron, `ForcePushDialog`, liste des remotes (« Aucun changement de comportement »).
- `ThemeSwitch`, `SearchBox`, `FetchStatus`, `ProfileBadge`, `RepoPicker`, ligne 1 de la `Toolbar`, autres boutons à libellé (Commit, Resolve…).
- Commandes et événements Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, `ux/`, specs, tokens (aucune couleur nouvelle).

## Documentation à mettre à jour
- `README.md`, section `Toolbar` (ligne ~109) : cinq boutons d'action de 32 px de haut (et non plus carrés de 56 px, libellé de 10 px au-dessus d'une icône de 24 px) : icône de 16 px devant un libellé de 12 px, lueur Halo autour du bouton ; commentaire sur `ActionSquare.svelte` si le composant est renommé.
- `README.md`, ligne ~110 (`SyncButton`) : « premier carré », « carré » et chevron « dans son coin bas droit » à remplacer par « premier bouton » et chevron à droite du libellé ; ligne ~120 (`PushButton`) : « second carré », « l'icône du carré » à reformuler ; autres mentions de « carré » (6 occurrences au total de « carré », « coin bas droit », « 56 px » dans la section).
- Rattrapage : vérifier au passage que le README ne garde aucun texte contraire à l'état livré dans ces sections. `.env.example` : aucune (variables inchangées).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/toolbar.spec.ts`, `e2e/button-icons.spec.ts`, `e2e/contrast.spec.ts`, `e2e/appearance.spec.ts`, et les fichiers dont les sélecteurs changent : `sync.spec.ts`, `push.spec.ts`, `stash.spec.ts`, `branch.spec.ts`, `busy-buttons.spec.ts`, `force-push.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `d424b2d`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : 15 fichiers, vérifications vertes ; écarts : `SearchBox` `height: 32px` (mesurait 26 px), tolérance de centrage 24 px à 1 280 px, chevron en cible à part dans une marge droite de 32 px | |
| 1 | reviewer | 1 bloquant (CA-27 : aucun test de position du point `danger`), 2 mineurs (commentaires « carrés », noms e2e `SQUARES`) | à corriger (`stories/S-92-revue-1.md`) |
| 2 | dev | terminé : test e2e de position du point `danger` (rouge constaté par mutation du CSS, restauré), mineurs 2 et 3 traités (commentaires, `SQUARES` renommé `ACTIONS`) ; vérifications vertes | |
| 2 | reviewer | aucun problème ; bloquant 1 levé ; trois points « pour information » (`SearchBox` à 32 px hors périmètre, marge droite de 32 px de Fetch, captures non ouvertes) : pris en compte (pour information) | validé (`stories/S-92-revue-2.md`) |
| fin | story-runner | `pnpm e2e` complet (727 tests) : vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié) | |
