# Story S-105 : `ConflictPane` s'ouvre sur le premier bloc en conflit

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-105-conflictpane-premier-bloc.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-105 (tranche valeur 26), dépend de S-38 (livrée : `ConflictPane`, `ConflictResolver`, `src/lib/conflictBlocks.ts`)
- Critères couverts : `specs/resoudre-les-conflits.md` CA-2 (évolution), CA-24, CA-25, CA-26
- Jobs servis : J-9
- Revue renforcée : non

## Objectif
Évolution de S-38 : à l'affichage d'un fichier texte en conflit, Ours, Theirs et Result s'alignent sur le premier bloc en conflit (3 lignes de contexte au-dessus), défilent ensemble, et sautent au bloc voulu après une flèche de « Conflict i / n » ou un Take this block (sauf édition au clavier de Result).

## Critères d'acceptation
- **`resoudre-les-conflits` CA-2** (modifié le 08/12/2026) : Étant donné un fichier texte en conflit sélectionné, alors `ConflictPane` affiche Ours et Theirs, puis Result. Ours et Theirs portent chacun leur branche et leur SHA abrégé (ex. « feature/profiles · a3f9c21 », « develop · e92a6b3 ») et sont teintés de leur lane. « Conflict i / n » et ses flèches passent d'un bloc en conflit au bloc suivant ou précédent. Chaque flèche aligne Ours, Theirs et Result sur le bloc visé, comme en CA-24 (3 lignes de contexte au-dessus), y compris quand Result a été édité au clavier (CA-25).
- **`resoudre-les-conflits` CA-24** (ajouté le 08/12/2026) : Étant donné un fichier texte en conflit, quand il s'affiche dans `ConflictPane` (sélection à la souris ou au clavier, ou fichier suivant après Mark as resolved, CA-5), alors Ours, Theirs et Result ne s'ouvrent pas en haut du fichier : chaque zone est défilée pour que sa première ligne visible soit la 3e ligne au-dessus de la première ligne du premier bloc en conflit dans cette zone (ex. bloc commençant à la ligne 120 de Result : première ligne visible 117). Le début du bloc est ainsi à la même hauteur dans les trois zones, et « Conflict i / n » affiche « Conflict 1 / n ». Si le bloc commence avant la ligne 4, la première ligne visible est la ligne 1. Quand je fais défiler l'une des trois zones (molette, trackpad, barre de défilement ou clavier), alors les deux autres défilent avec elle de la même hauteur : aucune ne défile seule (décision de l'humain du 08/12/2026).
- **`resoudre-les-conflits` CA-25** (ajouté le 08/12/2026) : Étant donné un fichier texte dont Result n'a pas été édité au clavier depuis le dernier Take this block, ou depuis l'ouverture du fichier si aucun Take this block n'a eu lieu, quand je fais Take this block côté Ours, côté Theirs ou des deux côtés (CA-3) et qu'il reste au moins un autre bloc en conflit, alors les trois zones s'alignent comme en CA-24 sur le prochain bloc encore en conflit, et « Conflict i / n » affiche son rang (ex. « Conflict 2 / 3 »). Le prochain bloc est le premier bloc encore en conflit sous le bloc pris ; s'il n'en reste aucun plus bas, c'est le premier bloc encore en conflit du fichier, au-dessus du bloc pris (ex. 3 blocs, bloc 1 laissé, Take sur le bloc 3 après le bloc 2 : alignement sur le bloc 1, « Conflict 1 / 3 »). Étant donné Result édité au clavier depuis le dernier Take this block, ou depuis l'ouverture du fichier si aucun Take this block n'a eu lieu, quand je fais Take this block, alors aucune des trois zones ne bouge (première ligne visible inchangée), et « Conflict i / n » affiche le rang du prochain bloc encore en conflit, choisi de la même façon. Le Take this block suivant, sans nouvelle édition au clavier entre les deux, aligne de nouveau les trois zones. Exemple sur 4 blocs : édition de Result à l'ouverture ; Take sur le bloc 1, l'écran ne bouge pas, « Conflict 2 / 4 » ; Take sur le bloc 2, saut au bloc 3 ; édition de Result ; Take sur le bloc 3, l'écran ne bouge pas, « Conflict 4 / 4 » (décisions de l'humain du 08/12/2026).
- **`resoudre-les-conflits` CA-26** (ajouté le 08/12/2026) : Étant donné un Take this block qui laisse le fichier sans aucun bloc en conflit, alors aucune des trois zones ne bouge (première ligne visible inchangée). Quand je fais Take all ours ou Take all theirs, alors aucune des trois zones ne bouge. Étant donné un fichier non fusionnable (CA-20), alors ni sa sélection ni Keep ours, Keep theirs ou Delete n'alignent l'affichage sur un bloc (décision de l'humain du 08/12/2026).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`, pont de test et dépôts d'exemple) ; `pnpm tauri dev` n'est pas utilisé par les preuves de revue
- Fichiers générés : aucun (aucune commande Tauri ni aucun type ne change ; `src/lib/bindings.ts` reste intact)
- Tokens de style : `src/lib/styles/tokens.css` (aucune couleur nouvelle)
- Conventions : composant Svelte `PascalCase` dans `src/lib/components/` ; CSS natif propre au composant, couleurs par les tokens seuls ; `<pre>` pour Ours et Theirs et `textarea` pour Result gardés, aucune dépendance ajoutée ; interface en anglais ; commits Conventional Commits en anglais ; lint : `pnpm lint:rs` et `pnpm lint` toujours deux commandes séparées

## Contexte technique
- Fichier principal : `src/lib/components/ConflictPane.svelte`. Il tient déjà `text` (contenu de Result), `pending` (rangs d'origine des blocs à faire), `current`, `lastRank`, `box` (le `textarea`), `go(delta)`, `show(i)`, `take(side)`, `takeEvery(side)` et `edited()` (branché sur `oninput`). `show(i)` règle aujourd'hui `box.scrollTop = block.start * 18` : la hauteur de ligne de 18 px est codée en dur (`.ln { min-height: 18px }`, `pre` et `textarea` en `line-height: 18px`) et doit disparaître au profit d'une hauteur de ligne commune aux trois zones lue dans le CSS (`getComputedStyle`).
- Remontage : le parent le remonte à chaque fichier (`{#key file}` dans `src/lib/screens/ConflictResolver.svelte`, usage vers la ligne 273) ; l'état « édité depuis le dernier Take » repart donc à faux à l'ouverture d'un fichier, y compris le fichier suivant après Mark as resolved.
- Logique de blocs : `src/lib/conflictBlocks.ts` (`parseBlocks` rend des `Block` avec `start`, `takeBlock`, `takeAll`, `conflictLines(plain, original, side, pending)` qui donne les lignes de Ours et Theirs à surligner, `remainingRanks`, `blockCounter`). La ligne de début d'un bloc dans Ours et dans Theirs se déduit de la même mise en correspondance que `conflictLines` ; la compléter dans ce fichier si besoin, sans changer les fonctions existantes.
- `stack.md`, « Zones de `ConflictPane` » (choix de l'humain, 08/12/2026) : garder `<pre>` et `textarea`, sans dépendance ; hauteur de ligne commune aux trois zones lue dans le CSS (plus de 18 px codés en dur) ; position d'un bloc = (ligne du début − 3) × hauteur de ligne, appliquée aux trois zones, bornée à 0 (bloc avant la ligne 4 : première ligne visible = ligne 1) ; un écouteur `scroll` par zone recopie le décalage sur les deux autres, avec un verrou contre le rebond ; édition au clavier de Result repérée par l'événement `input` du `textarea`, qui ne part pas quand le code remplace la valeur (Take this block, Take all, rechargement après Open in external editor) ; indicateur « édité depuis le dernier Take » : vrai à l'`input`, faux à chaque Take this block et à l'ouverture d'un fichier. Les trois zones doivent avoir la même hauteur de ligne et ne pas replier les lignes longues (pas de retour à la ligne automatique dans Result, sinon l'alignement par ligne est faux).
- Rang du prochain bloc après Take (CA-25) : premier bloc encore en conflit sous le bloc pris, sinon le premier encore en conflit du fichier au-dessus. Avec édition au clavier : pas de défilement, mais « Conflict i / n » prend quand même ce rang. `take()` met aujourd'hui `lastRank = rank` puis retire le bloc de `pending` ; `index` et `current` suivent `blocks` : vérifier que le rang affiché suit la règle ci-dessus (plus bas d'abord, sinon retour au premier).
- Aucun défilement : après Take all ours / theirs, après un Take qui vide `blocks`, et pour un fichier non fusionnable (`content.mergeable` faux : Keep ours, Keep theirs, Delete).
- Écran concerné de `ux.md` : `ConflictResolver` (`ux/ecrans/conflict-resolver.md`, section « Position de défilement » et composant `ConflictPane`) ; maquette `ux/maquettes/conflict-resolver.html`. Direction visuelle de `ux.md` (Neon, SF Mono 12 px pour le code) : aucun changement visuel attendu, seule la position de défilement change.
- Tests existants à étendre : `src/lib/components/ConflictPane.test.ts`, `src/lib/screens/ConflictResolver.test.ts`, `e2e/conflict-resolver.spec.ts`. jsdom ne fait aucune mise en page : les tests unitaires donnent une hauteur de ligne par le CSS (ou un `getComputedStyle` simulé) et lisent `scrollTop` ; la mesure réelle (première ligne visible = 3 lignes au-dessus du bloc, trois zones à la même hauteur) se fait dans l'e2e.
- Fixture existante `fixtures/conflict-merge.sh <dossier>` : `settings.txt` en 2 blocs, `notes.txt` en 1 bloc, `readme.txt` auto-fusionné. Elle ne place pas le premier bloc plus bas que la ligne 4 et ne donne pas 3 blocs : pour CA-24 (ex. ligne 120) et CA-25 (3 et 4 blocs), fabriquer le contenu dans le test unitaire ; si l'e2e en a besoin, étendre la fixture sans casser les tests existants (le README la décrit), ou fabriquer le dépôt dans le test.
- Aucune commande Tauri, aucun contrat, aucune migration : pas de Rust.

## Interface à vérifier
- **Écrans et états** : `ConflictResolver` (`ConflictPane`) : ouverture d'un fichier texte dont le premier bloc est plus bas que la ligne 4 ; premier bloc avant la ligne 4 (première ligne visible = ligne 1) ; défilement lié (molette dans chacune des trois zones) ; flèches de « Conflict i / n » ; Take this block sans puis avec édition au clavier de Result ; dernier Take (plus aucun bloc) et Take all ours / theirs (pas de saut) ; fichier suivant après Mark as resolved ; fichier non fusionnable (aucun alignement)
- **Tailles d'écran** : 1500×900 (portable en plein écran, ~1 500 px) ; 1280×720 (fenêtre minimale, second écran dédié ou petite fenêtre)
- **Adresse** : `http://localhost:1420` par `pnpm dev:web` (dépôt `fixtures/conflict-merge.sh` ouvert, merge en conflit ; port de `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] `resoudre-les-conflits` CA-2 → test d'interface : chaque flèche de « Conflict i / n » aligne Ours, Theirs et Result sur le bloc visé (3 lignes au-dessus), y compris après une saisie au clavier dans Result
- [ ] `resoudre-les-conflits` CA-24 → test d'interface : à l'affichage, première ligne visible = ligne du premier bloc − 3 dans chaque zone (ex. 120 donne 117), ligne 1 si le bloc commence avant la ligne 4, « Conflict 1 / n » ; défiler une zone défile les deux autres du même décalage sans rebond ; fichier suivant après Mark as resolved s'ouvre aligné ; e2e : mesure de la première ligne visible des trois zones sur un vrai rendu
- [ ] `resoudre-les-conflits` CA-25 → tests d'interface : Take sans édition saute au prochain bloc plus bas, sinon au premier restant au-dessus (3 blocs, Take sur le bloc 3 après le bloc 2 : bloc 1, « Conflict 1 / 3 ») ; avec édition au clavier de Result, rien ne bouge et le rang affiché est celui du prochain bloc ; scénario des 4 blocs de la spec (édition à l'ouverture, Take 1 sans saut « Conflict 2 / 4 », Take 2 saut au bloc 3, édition, Take 3 sans saut « Conflict 4 / 4 ») ; un remplacement de valeur par le code (Take, Take all) ne compte pas comme édition
- [ ] `resoudre-les-conflits` CA-26 → tests d'interface : Take qui vide les blocs, Take all ours, Take all theirs : première ligne visible inchangée ; fichier non fusionnable (sélection, Keep ours, Keep theirs, Delete) : aucun alignement

## Hors périmètre
- Tout changement de `crates/`, `src-tauri/`, `src/lib/bindings.ts`, des commandes Tauri et des types
- Les autres écrans, `OperationBanner`, les groupes de fichiers, Continue, Abort, Mark as resolved (sauf l'ouverture alignée du fichier suivant)
- Le surlignage des blocs, la couleur, la police, la mise en page des trois zones (aucun changement visuel)
- Une bibliothèque de défilement, d'éditeur ou de virtualisation (aucune dépendance)
- Les changements de `ux.md`, `ux/ecrans/conflict-resolver.md`, `stack.md` et des specs

## Documentation à mettre à jour
- `README.md`, puce « Merge / rebase (menu) », passage sur `ConflictPane` de S-38 : ajouter la position de défilement (S-105) : alignement sur le premier bloc en conflit (3 lignes de contexte), défilement lié des trois zones, saut au prochain bloc après Take this block (plus bas, sinon le premier restant au-dessus) sauf édition au clavier de Result, aucun saut sans bloc restant, après Take all ours / theirs ni pour un fichier non fusionnable ; liste des tests mise à jour. Le README dit que « Conflict i / n » est « le numéro d'origine du bloc courant » : garder cette précision.
- `.env.example` : aucun changement (aucune variable). Rattrapage : aucun constaté, le README et `.env.example` reflètent l'état du projet (S-104 comprise).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus `pnpm test:js src/lib/components/ConflictPane.test.ts`, `pnpm test:js src/lib/screens/ConflictResolver.test.ts` et `pnpm e2e e2e/conflict-resolver.spec.ts`
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `9f12e9b`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : alignement 3 lignes, défilement lié, saut après Take, fixture `conflict-merge-long.sh`, `sideStarts`, README ; vérifications vertes | — |
| 2 | reviewer | revue 1 (`stories/S-105-revue-1.md`) : aucun bloquant ni mineur | validé |
| 3 | run de fin | `pnpm e2e` complet vert ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage changé) | — |
