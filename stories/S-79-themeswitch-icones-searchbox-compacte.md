# Story S-79 : `ThemeSwitch` en trois icônes, `SearchBox` compacte avec loupe

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-79-themeswitch-icones-searchbox-compacte.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-79 (tranche valeur 18) : « `ThemeSwitch` en trois icônes (soleil, lune, écran) avec infobulle et nom accessible ; `SearchBox` compacte de 170 px avec loupe. Évolution de S-47 et S-30 »
- Critères couverts : `specs/choisir-l-apparence.md` CA-1, CA-2 ; `specs/explorer-l-historique.md` CA-17. Parties « icônes de `ThemeSwitch` et loupe de `SearchBox` » de `specs/choisir-l-apparence.md` CA-19, CA-20, CA-21 (les parties « boutons d'action carrés » de ces trois critères sont à S-78)
- Jobs servis : J-15, J-5
- Revue renforcée : non

## Objectif
Remplacer les trois segments texte de `ThemeSwitch` par trois icônes seules (soleil Light, lune Dark, écran System) avec infobulle et nom accessible, thème actif sur fond plein, et faire de `SearchBox` une recherche compacte de 170 px précédée d'une loupe.

## Critères d'acceptation
- **choisir-l-apparence CA-1** (modifié le 28/11/2026) : Étant donné `History` affiché, alors `ThemeSwitch` est visible dans la ligne 1 de sa barre d'outils sous la forme de trois icônes seules, sans libellé visible, dans l'ordre soleil (Light), lune (Dark), écran (System), suivies de sa flèche ; l'icône du thème actif est la seule posée sur un fond plein, qui atteint un contraste de 3:1 avec le fond de la barre d'outils, et elle est exposée comme sélectionnée aux technologies d'assistance ; `Welcome`, `ProfileSettings`, `DiffView` et les dialogues n'affichent pas `ThemeSwitch`.
- **choisir-l-apparence CA-2** (modifié le 28/11/2026) : Étant donné `ThemeSwitch`, quand je clique sur l'icône soleil, lune ou écran, alors toute l'interface prend respectivement le thème Light, Dark ou System immédiatement, sans redémarrage ni rechargement du dépôt, et cette icône devient celle du thème actif (CA-1).
- **explorer-l-historique CA-17** (modifié le 28/11/2026) : Étant donné `History`, alors `SearchBox` est à droite de la ligne 2 de la `Toolbar`, après le groupe des boutons d'action, avec une icône de loupe devant son champ de saisie ; sans résultat affiché, elle mesure 170 px de large ; quand je fais Cmd+F, alors `SearchBox` reçoit le focus.
- **choisir-l-apparence CA-19** (ajouté le 28/11/2026) : Étant donné chacune des trois icônes de `ThemeSwitch`, quand je la survole ou lui donne le focus clavier, alors une infobulle affiche le nom de son thème (« Light », « Dark » ou « System ») ; son nom accessible est ce même nom, et aucun texte n'est affiché à côté de l'icône.
- **choisir-l-apparence CA-20** (ajouté le 28/11/2026, partie icônes seules) : Étant donné `ThemeSwitch` et la loupe de `SearchBox`, alors leurs icônes ont le même trait (1,8 px), sans remplissage, sans libellé à côté.
- **choisir-l-apparence CA-21** (ajouté le 28/11/2026, partie icônes seules) : Étant donné chacune des quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non, alors les trois icônes de `ThemeSwitch` (l'icône active sur son fond plein comprise) et la loupe de `SearchBox` atteignent 3:1 sur leur fond.

## Décisions de l'humain
### Fiche (2026-11-28)
1. `SearchBox` : compteur, flèches et « Show matches only » à 170 px : 1b, contrôles toujours affichés à côté d'un champ réduit à 170 px (la boîte entière dépasse donc 170 px ; décision de l'humain, contre la lecture littérale de CA-17)

### Après la revue 1
1. Mineur 1 (infobulle de `ThemeSwitch` recouvre de 2 px le haut de `SearchBox`) : traiter (d'office), passage 2.
2. Mineur 2 (cibles de 24×24 px, `ux.md` sans minimum) : pris en compte (pour information) ; le reviewer n'attend rien.
3. Pas d'e2e d'absence de `ThemeSwitch` hors `History`, `button-icons.spec.ts` et `keyboard.spec.ts` non modifiés : pris en compte (pour information).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (inutile ici, aucun code Rust)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : aucun (`src/lib/bindings.ts` reste intact : aucune commande ni événement Tauri ne change)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs)
- Conventions : CSS natif, styles propres à chaque composant Svelte, aucune couleur nouvelle ; icônes Lucide (`@lucide/svelte/icons/<nom>`, `strokeWidth={1.8}`, sans remplissage) ; composants au nom exact de `ux.md` ; infobulle `role="tooltip"` écrite à la main, au survol et au focus, comme celle de `CommitGraph` et `FileStatusIcon` (ou le composant d'infobulle livré par S-78 s'il existe), aucune bibliothèque d'infobulles ; interface en anglais ; fenêtre minimale 1 280 × 720 ; accessibilité : tout au clavier, focus visible, jamais d'information portée par la couleur seule.

## Contexte technique
- `ux/ecrans/communs.md`, ligne `ThemeSwitch` (trois icônes seules, nom du thème en infobulle et en `aria-label`, flèche vers Palette et Halo ; états : thème actif, menu ouvert) ; `ux/ecrans/history.md`, ligne `SearchBox` (compacte, à droite de la ligne 2, loupe devant le champ, ⌘F ; états : vide, n résultats, aucun, filtre seul). « Direction visuelle » de `ux.md`, « Icônes » : trait 1,8 px, sans remplissage, icônes seules pour `ThemeSwitch` (soleil, lune, écran) et la loupe de `SearchBox`. Pas de maquette dédiée dans `ux/maquettes/`.
- `src/lib/components/ThemeSwitch.svelte` : aujourd'hui trois segments texte `role="radio"` dans un `role="radiogroup"` `aria-label="Theme"`, dans l'ordre Dark, Light, System, avec `button.on` (fond `--brand`, `--on-brand`, `--halo-brand`) ; flèche `aria-label="Appearance"` et menu `role="menu"` (Theme, Palette, case Halo) à garder inchangés (ordre Dark, Light, System du menu : CA-4, non modifié). À faire : segments en icônes Lucide `Sun`, `Moon`, `Monitor` (`sun`, `moon`, `monitor`), dans l'ordre Light, Dark, System, sans texte visible, `aria-label` = nom du thème (« Light », « Dark », « System »), `aria-checked` conservé, infobulle `role="tooltip"` au survol et au focus avec ce nom ; icône active sur fond plein `--brand` (≥ 3:1 sur le fond de la barre, icône ≥ 3:1 sur ce fond), focus visible. Props et callbacks (`theme`, `palette`, `halo`, `onchange`, `onpalettechange`, `onhalochange`) inchangés.
- `src/lib/components/SearchBox.svelte` : aujourd'hui champ `input[type="search"]` de 220 px (`aria-label="Search history"`, `aria-keyshortcuts="Meta+F"`, `kbd` « ⌘F » quand vide), puis compteur `[data-search-count]`, boutons Previous / Next match (flèches CSS), case « Show matches only » toujours affichés. À faire : icône `Search` (loupe) devant le champ (décorative, `aria-hidden`), `SearchBox` de 170 px de large sans résultat affiché ; sort et place du compteur, des flèches et de « Show matches only » : voir « À confirmer » 1. Props, `focus()` exporté (Cmd+F) et rappels inchangés ; comportement de recherche (`src/lib/search.ts`) inchangé.
- `src/lib/screens/History.svelte` : montage de `SearchBox` (ligne ~902) et de `ThemeSwitch` (ligne ~914) ; leur place (ligne 2 à droite pour `SearchBox`, ligne 1 à droite pour `ThemeSwitch`) est faite par S-78, qui les déplace sans les refaire. Ne toucher à la mise en page que si l'icône ou la largeur l'exige.
- Tests existants à adapter : `src/lib/components/ThemeSwitch.test.ts`, `SearchBox.test.ts`, `src/lib/screens/History.test.ts` ; e2e `e2e/appearance.spec.ts` (sélecteurs des segments : noms accessibles inchangés « Dark », « Light », « System »), `e2e/contrast.spec.ts`, `e2e/keyboard.spec.ts`, `e2e/search.spec.ts`, `e2e/button-icons.spec.ts` (icône de 16 px devant les boutons à libellé : `ThemeSwitch` et la loupe en sont exemptés, icônes seules).
- Tokens : `--brand`, `--on-brand`, `--halo-brand`, `--halo-focus`, `--focus`, `--border-strong`, `--surface`, `--surface-raised` de `src/lib/styles/tokens.css`.

## Interface à vérifier
- **Écrans et états** : `History` : `ThemeSwitch` en ligne 1 (trois icônes soleil, lune, écran, thème actif sur fond plein, infobulle au survol et au focus clavier, menu de la flèche ouvert) dans Light, Dark et System ; `SearchBox` en ligne 2 à droite (vide avec loupe et 170 px, saisie avec résultats, « aucun », filtre seul) ; Cmd+F ; Neon et Kraken, sombre et clair, Halo coché ou non (contraste des icônes).
- **Tailles d'écran** : 1500×900 (portable, plein écran, au bureau) ; 1920×1080 (second écran dédié, à la maison) ; 1280×720 (minimum de la fenêtre).
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] choisir-l-apparence CA-1 → `ThemeSwitch.test.ts` : trois boutons `role="radio"` sans texte visible, dans l'ordre Light, Dark, System, suivis de la flèche ; seul l'actif a `aria-checked="true"` et la classe de fond plein ; e2e `appearance.spec.ts` : `ThemeSwitch` présent dans `History` seulement (absent de `Welcome`, `ProfileSettings`, `DiffView`, dialogues) ; contraste 3:1 du fond plein sur le fond de la barre dans les quatre combinaisons
- [ ] choisir-l-apparence CA-2 → `ThemeSwitch.test.ts` : un clic sur chaque icône appelle `onchange` avec `light`, `dark` ou `system` ; e2e `appearance.spec.ts` : le thème change sans rechargement et l'icône cliquée devient l'active
- [ ] explorer-l-historique CA-17 → `SearchBox.test.ts` : loupe présente devant le champ, largeur de 170 px sans résultat ; e2e `search.spec.ts` : `SearchBox` à droite de la ligne 2 après le groupe des boutons d'action, 170 px, Cmd+F donne le focus
- [ ] choisir-l-apparence CA-19 → `ThemeSwitch.test.ts` : au survol et au focus clavier de chaque icône, infobulle `role="tooltip"` « Light » / « Dark » / « System » ; nom accessible identique ; aucun texte visible à côté de l'icône
- [ ] choisir-l-apparence CA-20 → `ThemeSwitch.test.ts` / e2e `button-icons.spec.ts` : icônes de `ThemeSwitch` et loupe au trait de 1,8 px, sans remplissage, sans libellé à côté
- [ ] choisir-l-apparence CA-21 → e2e `contrast.spec.ts` : dans les quatre combinaisons × Halo coché ou non, trois icônes de `ThemeSwitch` (active sur fond plein comprise) et loupe de `SearchBox` à 3:1 sur leur fond
- [ ] Réponse à « À confirmer » 1 → `SearchBox.test.ts` : comportement retenu du compteur, des flèches et de « Show matches only » (specs `explorer-l-historique` CA-18, CA-19, CA-21, CA-22 toujours vertes)

## Hors périmètre
- Disposition de la `Toolbar` en deux lignes, boutons d'action carrés, `ThemeSwitch` et `SearchBox` déplacés : S-78. Pas de refonte de la mise en page ici.
- Menu de la flèche de `ThemeSwitch` (Theme, Palette, Halo), mémorisation, suivi de macOS : inchangés (S-47, S-48).
- Logique de recherche, surlignage, navigation entre résultats, « Show matches only » dans le graphe : inchangés (S-30).
- `Toast` et messages de résultat (S-77, S-80 à S-91) ; commandes, événements et contrats Tauri, `bindings.ts`, crates Rust, `ux.md`, `stack.md`, specs.
- Icône de 16 px devant les autres boutons à libellé : inchangée.

## Documentation à mettre à jour
- `README.md` : ligne « `ThemeSwitch`, dans la barre d'outils de `History`, choisit Dark, Light ou System en un clic » : dire trois icônes (soleil Light, lune Dark, écran System) avec infobulle, ligne 1 de la `Toolbar` ; ligne du menu de la flèche inchangée dans le fond ; ligne « clavier seul » (`ThemeSwitch` : « segments ») : parler d'icônes ; section « Recherche dans l'historique » : `SearchBox` compacte de 170 px avec loupe, à droite de la ligne 2, et le comportement retenu à « À confirmer » 1.
- Rattrapage : à vérifier par `dev` dans les passages ci-dessus, tout texte contraire à l'état livré (« seconde ligne sous l'en-tête », « segments »).
- `.env.example` : aucune (variables inchangées, à jour).

## Terminé quand
- [ ] Tests, lint et build passent (`pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `6ea7155`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; vérifications vertes (tests, lint, build, e2e ciblé 133/133) | — |
| 1 | reviewer | revue 1 : 2 mineurs, 2 pour information | validé |
| 2 | dev | terminé ; mineur 1 traité (`top` de l'infobulle) ; vérifications vertes | — |
| 2 | reviewer | revue 2 : aucun problème | validé |
