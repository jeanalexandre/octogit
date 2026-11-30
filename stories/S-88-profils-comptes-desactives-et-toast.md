# Story S-88 : Profils et comptes, contrôles désactivés avec raison et échec d'écriture en `Toast`

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-88-profils-comptes-desactives-et-toast.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-88 (tranche valeur 19) : « Profils et comptes : Create profile et Save désactivés tant qu'un des quatre champs manque, infobulle des champs manquants (y compris dans la confirmation à l'Échap) ; échec d'écriture d'un `.git/config` après Save en `Toast` qui nomme le dépôt, profil enregistré ; `RepoPicker` désactivé : sélecteur et liste atténués, une seule infobulle et un seul arrêt de focus pour la liste. Évolution de S-7, S-13, S-71 »
- Critères couverts : `specs/configurer-les-profils.md` CA-2, CA-3, CA-19, CA-21 ; `specs/changer-de-compte.md` CA-10
- Jobs servis : J-11, J-18
- Revue renforcée : oui (architecture : changement d'un contrat existant, `SavedProfileView.failed` de la commande `save_profile`, qui passe de chemins seuls à chemin et message brut)

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-88` ; branche `story/S-88` ; base `main` (c7e927d)
- Environnement local : `.env.local` du worktree, créneau 2 : `OCTOGIT_PORT=1422`, `OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-88/.dev-data/slot-2`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe ni `cd`

## Objectif
Create profile, Save et le Save de la confirmation à l'Échap sont désactivés tant que Name, `user.name`, `user.email` ou la clé SSH manque, avec une infobulle qui liste les champs manquants ; l'échec d'écriture d'un `.git/config` après Save s'annonce par un `Toast` d'erreur qui nomme le dépôt ; `RepoPicker` pendant une opération en cours a un sélecteur et une liste atténués, chacun avec sa seule infobulle « Operation in progress. », la liste n'ayant qu'un arrêt de focus.

## Critères d'acceptation
- **configurer-les-profils CA-2** (modifié le 28/11/2026) : Étant donné aucun profil, quand `ProfileSettings` s'ouvre, alors seul le formulaire « Create a first profile » s'affiche (Name, `user.name`, `user.email`, SSH key), `user.name` vide par défaut, rien repris de `~/.gitconfig`. Tant qu'un de ces quatre champs manque, Create profile est désactivé et atténué, sans aucun texte ajouté dans le formulaire ; au survol et au focus clavier du bouton, une infobulle liste les seuls champs manquants, séparés par des virgules avec « and » avant le dernier : « <champ> is required. » pour un champ, « <champs> are required. » pour plusieurs (ex. « user.email is required. », « user.name and user.email are required. », « Name, user.name and user.email are required. ») ; ni un clic ni un raccourci clavier ne crée le profil.
- **configurer-les-profils CA-3** (modifié le 28/11/2026) : Étant donné un profil saisi (nom, couleur, `user.name`, `user.email`, clé, signature cochée), quand je clique sur Save puis relance Octogit, alors le profil réapparaît dans la liste avec exactement ces valeurs. Tant que Name, `user.name`, `user.email` ou la clé SSH manque, y compris pour un profil existant sans clé SSH, Save est désactivé et atténué, sans texte ajouté, avec la même infobulle que Create profile (CA-2) ; ni un clic ni un raccourci clavier n'enregistre le profil.
- **configurer-les-profils CA-19** (modifié le 28/11/2026) : Étant donné des modifications non enregistrées sur le profil Work, quand je fais Échap, alors « Discard changes to profile Work? » propose Save, Discard et Cancel : Save enregistre puis ferme, Discard ferme sans enregistrer, Cancel reste sur `ProfileSettings` avec les modifications. Tant que Name, `user.name`, `user.email` ou la clé SSH manque, ce Save est désactivé et atténué, avec la même infobulle que CA-3 ; un clic ne l'enregistre pas et ne ferme pas `ProfileSettings`.
- **configurer-les-profils CA-21** (ajouté le 28/11/2026) : Étant donné une erreur de Git ou du système pendant ce parcours (génération d'une clé, CA-6 ; écriture du profil, CA-3 ; copie dans le presse-papiers, CA-7), alors un `Toast` d'erreur affiche un message d'une ligne ; il est encore affiché 12 s après son apparition et ne disparaît que par son bouton de fermeture ; il porte un lien « Details » qui montre la sortie brute de Git seulement quand l'erreur vient de Git (comme `specs/synchroniser.md`, CA-20 et CA-29). Étant donné le profil Work rattaché à 3 dépôts à réécrire (CA-18), dont 1 dont l'écriture du `.git/config` échoue, quand je fais Save, alors le profil reste enregistré, les 2 autres dépôts sont réécrits, et un `Toast` d'erreur de même durée affiche « Could not update <chemin>: <message brut> » avec le chemin de ce dépôt et un lien « Details » qui montre la sortie brute du système ou de Git. Étant donné Create profile, Save, Generate ed25519… ou Copy public key réussis, alors aucun `Toast` n'apparaît. Le résultat de Test connection (CA-8 à CA-10), le message de fichier existant de Generate ed25519… (CA-6, sous son champ) et la liste des dépôts non mis à jour (CA-20) ne sont jamais des `Toast`.
- **changer-de-compte CA-10** (modifié le 28/11/2026) : Étant donné un merge, un rebase, un cherry-pick ou un revert en cours dans le dépôt ouvert, y compris lancé au terminal, quand j'ouvre `RepoPicker`, alors le sélecteur de profil et la liste des dépôts récents sont désactivés : atténués, sans texte ajouté dans `RepoPicker`. Le sélecteur a sa propre infobulle « Operation in progress. », au survol et au focus clavier. La liste a une seule infobulle « Operation in progress. » pour toute la liste : elle s'affiche au survol de n'importe quelle ligne et au focus de la liste ; la liste n'a qu'un arrêt de focus, et ses lignes ne s'atteignent pas une par une au clavier (décision de l'humain du 28/11/2026 ; même forme de raison que `specs/synchroniser.md` CA-21 et `specs/preparer-un-commit.md` CA-34). Ni le choix d'un profil ni un clic sur un dépôt de la liste n'ouvre un autre dépôt ; l'opération terminée ou abandonnée, sélecteur et liste sont de nouveau actifs, sans infobulle de raison, et les lignes de la liste se parcourent de nouveau une par une.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, ou `OCTOGIT_PORT` de `.env.local`)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (contrat `save_profile` modifié ; jamais édité à la main)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), aucune couleur nouvelle
- Conventions : composants Svelte au nom exact de `ux.md` ; état partagé `Toast` de S-77 écrit à la main ; raison d'un contrôle désactivé : `aria-disabled`, jamais `disabled` (le focus clavier reste sur le contrôle), infobulle `role="tooltip"` écrite à la main, au survol et au focus, aucune bibliothèque d'infobulles, jamais `title` ; CSS natif ; noms en anglais, `camelCase` en TypeScript, `snake_case` en Rust ; interface en anglais ; texte ≥ 12 px, jamais d'information par la couleur seule

## Contexte technique
- Specs validées le 28/11/2026. Écrans : `ProfileSettings` (`ux/ecrans/profile-settings.md`, maquette `ux/maquettes/profile-settings.html`, sections 1 et 2), `RepoPicker` (`ux/ecrans/communs.md`, ligne `RepoPicker`, maquette `ux/maquettes/history.html` section 8), `Toast` (`ux/ecrans/communs.md`, principe 7 de `ux.md`) ; « Direction visuelle » de `ux.md` et tokens de `ux/tokens.md`. Pas de couleur nouvelle.
- Dépend de S-77 : file `src/lib/toasts.svelte.ts`, `emit({ variant: "simple" | "error", text, details? })` (fusionne les `Toast` identiques), couche `Toast` montée dans `src/App.svelte`. Un `Toast` d'erreur dure jusqu'à fermeture. Voir `stories/S-77-composant-toast-commun.md` et `src/lib/gitError.ts` (`splitGitError`).
- Infobulle de raison : modèle `src/lib/components/ActionSquare.svelte` (survol sur le conteneur, focus sur le bouton, `aria-describedby` quand elle s'affiche, `role="tooltip"`). `ThemeSwitch.svelte` et `CommitGraph.svelte` en ont aussi. Réutiliser ce patron ; extraire un petit composant d'infobulle seulement si cela évite de copier le même code trois fois.
- Create profile et Save : `src/lib/components/ProfileForm.svelte` (bouton `type="submit" class="primary" disabled={!canSubmit}`, vers la ligne 324 ; `if (canSubmit) onsubmit()` vers la ligne 175, déjà gardé pour le clavier). Passer à `aria-disabled` avec infobulle des champs manquants, sans texte dans le formulaire. Liste des champs manquants (Name, `user.name`, `user.email`, SSH key, dans cet ordre) et formulation « X is required. » / « X, Y and Z are required. » à écrire en une fonction pure testée seule.
- `src/lib/screens/ProfileSettings.svelte` : `canSubmit` (vers la ligne 99) vaut aujourd'hui « Name, `user.name`, `user.email` remplis, règles à motif non vide, et clé SSH seulement en création, ou modifié ». Spec : la clé SSH est aussi requise pour Save d'un profil existant. Garder les règles à motif non vide et la condition « modifié » (la spec ne les change pas). Le Save du dialogue « Discard changes… » (vers la ligne 385, `disabled={!canSubmit}`) reçoit la même infobulle ; un clic ne l'enregistre pas et ne ferme rien. Le focus initial du dialogue est sur Cancel (`use:focusOnMount`) et la piste de focus (`button:not(:disabled)`, vers la ligne 227) doit rester valable avec un Save en `aria-disabled`.
- Échec d'écriture d'un dépôt après Save : `src-tauri/src/propagate.rs`, `save_and_propagate` ; `failed: Vec<String>` (chemins) de `SavedProfileView` est rempli sur `Err(_)` de `octogit_identity::local::propagate_profile` (`crates/identity/src/local.rs`, qui rend `Result<Propagation, String>`). Le message brut de cette `Err` est aujourd'hui jeté : le garder avec le chemin (par exemple `failed: Vec<{ path, message }>`), et régénérer `src/lib/bindings.ts` (`pnpm gen:bindings`). Mettre à jour les sites : `src-tauri/src/commands.rs`, `src-tauri/examples/octogit-bridge.rs` (pont de test), `src/App.svelte` `saveProfile` (vers la ligne 2030, type de retour `{ notUpdated: string[]; failed: string[] }`) et `ProfileSettings.svelte` (`onsave`, `failed`, vers les lignes 41, 83, 341-353).
- Rendu : `ProfileSettings.svelte` affiche aujourd'hui `failed` dans un bloc `notice` « n repositories not updated: writing to .git/config failed. » : le remplacer par un `Toast` d'erreur par dépôt en échec, texte « Could not update <chemin>: <message brut> » en une ligne, « Details » avec la sortie brute du système ou de Git (la `Err` de `propagate_profile`). Le profil reste enregistré, les autres dépôts sont réécrits, le bloc `notUpdated` (CA-20) reste un état de l'écran. Aucun `Toast` de succès. Les autres erreurs du parcours (génération de clé, écriture du profil, presse-papiers) : aujourd'hui `error` en `<p class="error" role="alert">` dans `ProfileSettings.svelte` ; les passer en `Toast` d'erreur (CA-21, premier alinéa), sauf le résultat de Test connection, le message « fichier existant » de Generate ed25519… et la liste de CA-20, qui restent dans l'écran. « Details » seulement si l'erreur vient de Git.
- `src/lib/components/RepoPicker.svelte` : `operationBlocked` ; aujourd'hui un `<p class="reason" role="status">Operation in progress.</p>` s'ajoute dans le menu, les options du sélecteur sont `aria-disabled` sans infobulle, et chaque ligne de la liste est un `<button disabled title="Operation in progress.">`. À faire : supprimer le texte ajouté et les `title` ; infobulle propre au sélecteur (survol et focus) ; une seule infobulle pour la liste (survol de n'importe quelle ligne, focus de la liste) ; la liste devient un seul arrêt de focus (`tabindex="0"` sur le conteneur, lignes `tabindex="-1"` et `aria-disabled`) tant que `operationBlocked`, et ses lignes se parcourent de nouveau une par une après l'opération, sans infobulle. Un clic ou un choix de profil n'ouvre rien tant que bloqué (déjà garanti : `choose` et `onclick` rendent tôt). « Open folder… » et « Clone… » ne sont pas visés par la spec : ne pas y toucher. `Welcome` n'a pas d'opération en cours.
- Tests existants à adapter : `src/lib/screens/ProfileSettings.test.ts`, `src/lib/components/RepoPicker.test.ts`, `src/lib/components/OperationBlocked.test.ts`, `e2e/profiles.spec.ts`, `e2e/switch-profile.spec.ts`, `e2e/operation-guard.spec.ts`, et les tests Rust de `propagate` (`src-tauri/src/propagate.rs` et ses tests). Après changement de `SavedProfileView`, lancer une fois `cargo test --workspace --no-run` et corriger tous les sites signalés avant les tests. Échec d'écriture de `.git/config` simulable par un `.git/config` en lecture seule dans un dépôt de fixture.
- Reports : aucun point « reporter vers S-88 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `ProfileSettings` : « Create a first profile » avec Create profile désactivé et son infobulle (un, deux et trois champs manquants, au survol et au focus clavier) ; profil existant sans clé SSH, Save désactivé avec « SSH key is required. » ; dialogue « Discard changes to profile Work? » avec Save désactivé et son infobulle ; `Toast` d'erreur « Could not update <chemin>: … » avec « Details » ouvert, après Save d'un profil rattaché à plusieurs dépôts dont un en échec, et `Toast` encore affiché à 12 s ; bloc « not updated: local settings changed by hand » toujours dans l'écran ; Save réussi sans `Toast`. `History` : `RepoPicker` ouvert pendant un merge ou un rebase en cours, sélecteur et liste atténués, infobulle du sélecteur, infobulle unique de la liste (survol d'une ligne, focus de la liste), un seul arrêt de focus à la tabulation ; `RepoPicker` actif après l'opération. Les quatre combinaisons Neon / Kraken × sombre / clair pour l'atténué et l'infobulle.
- **Tailles d'écran** : 1500×900 (portable, plein écran) ; 1920×1080 (second écran dédié) ; 1280×720 (minimum de la fenêtre)
- **Adresse** : `http://localhost:1420` (lancé par `pnpm dev:web` ; `OCTOGIT_PORT` dans `.env.local` en worktree)

## Tests à écrire d'abord
- [ ] configurer-les-profils CA-2 → Vitest : fonction des champs manquants (1, 2, 3, 4 champs, ordre et « and ») ; `ProfileSettings.test.ts` : Create profile `aria-disabled`, aucun texte ajouté dans le formulaire, infobulle au survol et au focus, ni clic ni Entrée ne crée ; e2e `profiles.spec.ts`
- [ ] configurer-les-profils CA-3 → Vitest : Save désactivé pour un profil existant sans clé SSH avec la même infobulle, ni clic ni raccourci n'enregistre ; Save actif et profil retrouvé après relance quand tout est saisi (e2e `profiles.spec.ts`)
- [ ] configurer-les-profils CA-19 → Vitest : Save du dialogue « Discard changes… » désactivé avec la même infobulle, un clic n'enregistre pas et ne ferme pas ; Discard et Cancel inchangés
- [ ] configurer-les-profils CA-21 → Rust (`propagate`) : un dépôt dont l'écriture échoue donne chemin et message brut, le profil reste enregistré, les autres dépôts sont réécrits ; Vitest : `Toast` d'erreur « Could not update <chemin>: <message> » avec « Details », aucun `Toast` pour Create profile, Save, Generate ed25519… et Copy public key réussis, résultat de Test connection et liste de CA-20 jamais en `Toast` ; e2e : `Toast` encore affiché à 12 s, fermé seulement par son bouton
- [ ] changer-de-compte CA-10 → Vitest `RepoPicker.test.ts` : opération en cours, aucun texte « Operation in progress. » dans le menu, infobulle du sélecteur au survol et au focus, infobulle unique de la liste au survol d'une ligne et au focus, un seul arrêt de focus, ni choix de profil ni clic n'ouvre un dépôt ; après l'opération, plus d'infobulle et lignes parcourues une par une ; e2e `operation-guard.spec.ts` ou `switch-profile.spec.ts`

## Hors périmètre
- Le composant `Toast`, sa file et sa couche : S-77. Résultat de Test connection, message « fichier existant » de Generate ed25519… et liste CA-20 : restent des états de l'écran.
- Create profile, Save, Delete profile et règles hors des critères listés : comportement inchangé (condition « modifié » de Save, règles à motif non vide).
- `CloneDialog` et Clone désactivé : S-89. Blocage d'identité et menu de `ProfileBadge` : S-90 et S-91. « Open folder… » et « Clone… » de `RepoPicker`.
- Autres désactivations pendant une opération (Toolbar, `RefContextMenu`, `CommitDetail`) : S-82 à S-87.
- `crates/identity` (logique de propagation, règles de comparaison), `ux.md`, `stack.md`, specs.

## Documentation à mettre à jour
- `README.md`, section Profils, puce « Modifier un profil » (ligne 151) : un dépôt dont la réécriture échoue n'est plus listé dans l'écran (« 1 repository not updated: writing to .git/config failed. ») mais annoncé par un `Toast` d'erreur « Could not update <chemin>: <message> » avec « Details » ; la liste des dépôts changés à la main reste dans l'écran.
- `README.md`, section Profils : Create profile et Save (et le Save de « Discard changes… ») désactivés tant que Name, `user.name`, `user.email` ou la clé SSH manque, avec infobulle des champs manquants ; la ligne 141 dit que Save « reste désactivé tant qu'un motif est vide » : la garder et y ajouter la clé SSH. Erreurs du parcours en `Toast` d'erreur, aucun `Toast` de succès.
- `README.md`, passages sur `RepoPicker` (lignes 29 à 32, 100, 109, 142) : pendant une opération en cours, sélecteur et liste atténués, une infobulle « Operation in progress. » pour le sélecteur et une pour la liste, un seul arrêt de focus pour la liste, plus de texte ajouté dans le menu. Lire ces lignes et n'y changer que ce qui décrit l'ancien comportement.
- Contrat : mentionner que `save_profile` rend `failed` avec chemin et message (`src/lib/bindings.ts` régénéré).
- Rattrapage : aucun constaté sur `.env.example` (variables inchangées). README : vérifier à la lecture que les passages touchés ci-dessus sont à jour de S-77 à S-81 ; corriger tout retard constaté sous la mention « rattrapage ».
- `.env.example` : aucune.

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build` ; `pnpm e2e` pour les parcours touchés (`profiles`, `switch-profile`, `operation-guard`) ; `pnpm audit:deps`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : contrat `failed: Vec<FailedRepositoryView { path, message }>`, `ReasonTip` réutilisé, tests, lint, build, e2e verts | |
| 1 | reviewer | 1 bloquant (test « aucun Toast » sans création), 4 mineurs, 1 point à décider | à corriger |
| 2 | dev | terminé : test Create profile sans Toast, liste vide sans arrêt de focus, `isKeyFileExists`, infobulle de la liste au-dessus ; tests, lint, build, e2e verts | |
| 2 | reviewer | aucun problème | validé |

## Décisions de l'humain

### Après la revue 1
- Bloquant 1 : traité (passage 2).
- Mineurs 2, 4, 5 : traiter (d'office), corrigés au passage 2.
- Mineur 3 : pris en compte (pour information), acceptable selon CA-21.
- Save désactivé sans infobulle pour un profil sans modification ou une règle au motif vide : va dans « À décider » (texte d'interface que la spec ne donne pas), la story continue sans lui.

### Après la revue 2
- Point « à décider » repris de la revue 1 : déjà consigné, pas de nouvelle entrée.
- S-88.1 (réponse de l'humain, 30/11/2026) : b, laisser Save désactivé sans infobulle pour un profil sans modification et pour une règle au motif vide. Aucun changement de code.
