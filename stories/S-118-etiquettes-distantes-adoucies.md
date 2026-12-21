# Story S-118 : Étiquettes distantes adoucies

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-118-etiquettes-distantes-adoucies.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-118 (tranche valeur 32), dépend de S-94
- Critères couverts : `specs/explorer-l-historique.md` CA-3, CA-8, CA-51 (évolutions du 19/12/2026)
- Jobs servis : J-1, J-5
- Revue renforcée : non

## Objectif
Adoucir la `RefLabel` distante seule (contour plein à 50 % de la lane, sans remplissage, sans pointillés, nom en `muted`, sans lueur Halo) et passer le contour du rappel de branche (survol ou focus) à 25 %, sans lueur.

## Critères d'acceptation
- **explorer-l-historique CA-3** (modifié le 19/12/2026) : Étant donné une branche poussée sur `origin` par un autre clone après le dernier fetch, quand j'ouvre le dépôt, alors un fetch part sans geste de ma part et la branche apparaît dans le graphe avec une `RefLabel` de la variante distante seule (CA-8).
- **explorer-l-historique CA-8** (modifié le 19/12/2026) : Étant donné une `RefLabel`, alors sa variante suit son état : pleine si synchronisée, pleine avec anneau si en avance, tag pour un tag ; distante seule (`origin/…` sans branche locale sur ce commit) : contour plein, sans aucun pointillé, de la couleur de sa lane à 50 % d'opacité, sans remplissage, nom en couleur `muted` avec un contraste d'au moins 4,5:1 sur son fond ; chaque étiquette porte le nom de la ref en texte. Étant donné le thème effectif sombre et Halo coché, alors une `RefLabel` distante seule ne porte aucune lueur.
- **explorer-l-historique CA-51** (modifié le 19/12/2026) : Étant donné `feature/graph` sur le commit 9e1b7c4 et son premier parent b8e2d93 sans aucune `RefLabel`, quand je survole la ligne de b8e2d93, ou qu'elle reçoit le focus clavier, alors la colonne des refs de cette ligne affiche une étiquette « feature/graph » sans remplissage, au contour plein de la couleur de sa lane à 25 % d'opacité (moitié de celle d'une `RefLabel` distante seule, CA-8), au nom en couleur `muted` avec un contraste d'au moins 4,5:1 sur son fond, tronquée comme une `RefLabel` ; avec le thème effectif sombre et Halo coché, elle ne porte aucune lueur ; un double-clic sur cette étiquette ne fait aucun checkout et un clic droit dessus n'ouvre aucun menu de branche ; quand la ligne n'est plus survolée ni focalisée, l'étiquette disparaît. Étant donné une ligne qui porte une `RefLabel`, ou dont aucune branche n'est atteinte en remontant les premiers parents, alors aucune étiquette translucide n'apparaît.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test et dépôts d'exemple) ; à couper après usage
- Fichiers générés : aucun touché (`src/lib/bindings.ts` par `pnpm gen:bindings`, non concerné)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`, seule source des couleurs ; aucune couleur nouvelle)
- Conventions : CSS natif, styles propres au composant Svelte, couleurs par les tokens ; lueur Halo en `box-shadow` (étiquettes) ; texte ≥ 12 px, WCAG AA (4,5:1) dans les deux thèmes ; noms d'interface en anglais ; Conventional Commits en anglais ; entrée de changelog en français sous « Unreleased » de `CHANGELOG.md` (la story change ce que voit l'utilisateur)

## Contexte technique
- `src/lib/components/RefLabel.svelte` : classe `.remote` (aujourd'hui `border-style: dashed`, fond `color-mix(... 14%, var(--surface))`, texte `--ink`, icône nuage) et classe `.recall` (contour `color-mix(in srgb, var(--lane) 50%, transparent)`, fond transparent, texte `--muted`). La distante prend le contour à 50 % sans remplissage et le nom en `muted` ; le rappel passe à 25 %. Aucune lueur Halo sur `.remote` ni `.recall` (les règles Halo existantes ne visent que `.synced` et `.ahead` : vérifier qu'aucune lueur n'arrive par ailleurs, ex. fil des refs, `--halo-refs`, sans toucher au fil). Le commentaire d'en-tête du composant (« pointillés avec nuage ») est à corriger. Garder l'icône nuage et le nom en texte.
- `src/lib/components/CommitGraph.svelte` : l'étiquette prioritaire (`variant={labels[0].variant}`, ligne ~727), les étiquettes flottantes entières (ligne ~742, même `RefLabel`) et le « +n » (`.more`, ligne ~735, sans variante) : la variante flottante suit la même classe sans code propre ; ne changer `CommitGraph.svelte` que si une règle CSS locale surcharge l'étiquette distante.
- Tests existants à mettre à jour : `e2e/fetch.spec.ts` (ligne 34 : `border-top-style` `dashed` attendu, CA-3), `e2e/refs.spec.ts` (lignes 166-167 : `remote.border` `dashed`, CA-8), `e2e/refs-column.spec.ts` (lignes ~270-291 : contour du rappel attendu à 50 %, passe à 25 %, CA-51). Cohérence à vérifier : `e2e/contrast.spec.ts` (lignes 122-123, contraste de l'étiquette distante ; ligne 211, rappel), `src/lib/components/RefLabel.test.ts`, `src/lib/styles/halo.test.ts`.
- Écrans et composants de `ux.md` : `RefLabel` et `CommitGraph` de `History` (`ux/ecrans/history.md`, maquette `ux/maquettes/history.html`), section « Direction visuelle » de `ux.md` (révision du 19/12/2026, rayons 5 px pour les étiquettes), `ux/tokens.md` pour `--lane-n`, `--muted`, `--surface`.
- `stack.md`, « Interface » : lueur Halo en CSS natif, `box-shadow` flou seul ; vérification de la lueur à l'œil seulement (CA-25, exception). L'absence de lueur sur la distante et le rappel se teste, elle, par style calculé (`box-shadow: none` en thème sombre, Halo coché).
- Fixtures déjà là : dépôt `refs` (étiquette `origin/…` seule) et dépôt `recall` (« Add profiles » sans étiquette).

## Interface à vérifier
- **Écrans et états** : `History` : `RefLabel` distante seule (ligne avec `origin/…` sans locale, y compris `origin/fresh` après le fetch d'ouverture), variante flottante au survol et « +n » sur un commit à plusieurs refs, rappel de branche au survol et au focus clavier ; thèmes clair et sombre, Halo coché (sombre) et décoché, palettes Neon et Kraken
- **Tailles d'écran** : 1500×900 (portable et second écran, plein écran) ; 1280×720 (fenêtre minimale)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web`)

## Tests à écrire d'abord
- [ ] explorer-l-historique CA-3 → `e2e/fetch.spec.ts` : l'étiquette `origin/fresh` (variante `remote`) a un contour `solid` et non `dashed`, à l'ouverture sans geste
- [ ] explorer-l-historique CA-8 → `e2e/refs.spec.ts` : distante `border-top-style` `solid`, aucun `dashed` ; fond transparent ; couleur de contour = lane à 50 % ; nom en `muted` ; `box-shadow` `none` en thème sombre Halo coché ; les autres variantes inchangées
- [ ] explorer-l-historique CA-8 → `src/lib/components/RefLabel.test.ts` ou `e2e/contrast.spec.ts` : le nom de la distante tient 4,5:1 sur son fond dans les quatre combinaisons thème et Halo
- [ ] explorer-l-historique CA-51 → `e2e/refs-column.spec.ts` : contour du rappel à 25 % (`color-mix(in srgb, var(--lane) 25%, transparent)`), fond transparent, nom en `muted`, aucune lueur en sombre Halo coché ; contraste dans `e2e/contrast.spec.ts` toujours vert

## Hors périmètre
- Variantes pleines (synchronisée, en avance), tag, stash, fil des refs : inchangés.
- Gestes, troncature, icônes, ordre de priorité des étiquettes, calcul du rappel (`src/lib/laneBranch.ts`).
- `ux.md`, `ux/`, `stack.md`, specs : déjà amendés ; ne pas les éditer.
- Aucun changement Rust, contrat ou dépendance.

## Documentation à mettre à jour
- `docs/features/history-graph.md` : ligne 15 (rappel : contour à 25 %, sans lueur) et description de l'étiquette distante seule (contour plein à 50 %, nom `muted`, sans lueur) ; aussi la ligne 39 si elle parle de variante.
- `docs/features/appearance-and-keyboard.md` : ligne 12 (Halo sur les « solid labels ») : préciser que l'étiquette distante seule et le rappel n'ont pas de lueur, si utile.
- `CHANGELOG.md` : entrée en français sous « Unreleased » (étiquettes distantes plus discrètes).
- README et `.env.example` : à jour, aucun rattrapage ; rien à changer.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`pnpm e2e e2e/fetch.spec.ts`, `pnpm e2e e2e/refs.spec.ts`, `pnpm e2e e2e/refs-column.spec.ts`, `pnpm e2e e2e/contrast.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `f17f0de`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué sur question : code et e2e liés verts (116 + 23), docs faites ; `pnpm test` rouge (3 échecs `src/release.test.ts`, runner macOS-15, commit 3b126e5), `pnpm format:check` rouge (`crates/git/src/stage.rs:206`, commit 1cb97c2), `pnpm tauri build` non conclu (dmg) | — |
| 1b | dev | reprise après réponses : tests, lint, format, `pnpm tauri build` (app + dmg) verts, e2e liés 116 passés | — |
| 1 | reviewer | revue 1 : 1 mineur (commentaire obsolète) | validé |
| 2 | dev | commentaire du stash corrigé ; tests, lint, format, `pnpm tauri build`, e2e liés verts | — |
| 2 | reviewer | revue 2 : aucun problème, mineur de la revue 1 levé | validé |
| fin | run de fin | `pnpm e2e` complet (868 tests) vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) | — |

## Décisions de l'humain
### Après la revue 1
- Mineur 1 (commentaire du stash obsolète, `RefLabel.svelte:333`) : traiter (d'office), passage 2.

### Questions en attente (passage 1)
1. Échecs préexistants hors story (`src/release.test.ts` x3, `cargo fmt` sur `crates/git/src/stage.rs`) : réponse de l'humain : a) les corriger dans un commit à part avant S-118. Pas de correction dans S-118.
2. `pnpm tauri build` : réponse de l'humain : oui, relancer et constater en entier au prochain passage.
