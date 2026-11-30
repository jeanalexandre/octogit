# Story S-89 : Clone désactivé avec une seule raison en infobulle, dossier non vide signalé avant le clic

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-89-clone-raison-en-infobulle.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-89 (tranche valeur 19)
- Critères couverts : `specs/demarrer-un-depot.md` CA-8, CA-14, CA-17, CA-18, CA-26
- Jobs servis : J-10
- Revue renforcée : non

## Worktree
- Chemin : `/Users/jaja/Dev/Perso/octogit-wt/S-89` ; branche `story/S-89` ; base `main` (efe3d60)
- Environnement local : `.env.local` du worktree, créneau 2 : `OCTOGIT_PORT=1422`, `OCTOGIT_DATA_DIR=/Users/jaja/Dev/Perso/octogit-wt/S-89/.dev-data/slot-2`
- Commandes : `pnpm --dir <chemin> <script>`, `git -C <chemin> …`, sans préfixe ni `cd`

## Objectif
Dans `CloneDialog`, Clone désactivé est atténué, sans texte ajouté, avec une seule raison en infobulle (profil, URL, dossier, dossier non vide, https) ; le dossier non vide est signalé sous le champ avant tout clic, https décoché ne se refuse plus au clic, et un clone réussi n'affiche aucun `Toast`. Évolution de S-27, S-28, S-54, S-71.

## Critères d'acceptation
- **demarrer-un-depot CA-8** (modifié le 26/11/2026, puis le 28/11/2026) : Étant donné `Welcome` ou `RepoPicker`, quand je choisis Clone…, alors `CloneDialog` s'ouvre avec la liste des profils dans l'ordre de `ProfileSettings`, aucun sélectionné ; Clone reste désactivé tant qu'un profil, une URL et un dossier ne sont pas renseignés. Désactivé, Clone est atténué, sans texte ajouté dans `CloneDialog` ; au survol et au focus clavier, une infobulle donne une seule raison, la première qui s'applique dans cet ordre : « Choose a profile. », « Enter a URL. », « Choose a folder. », « The folder is not empty. » (CA-14), « HTTPS cloning is not supported. » (CA-18). Par exemple, profil choisi et URL vide : « Enter a URL. », même si le dossier manque aussi. Aucune raison ne s'applique : Clone est actif, sans infobulle de raison. Exception : quand je choisis Clone… depuis l'état « No repositories for Perso » de `Welcome` (`specs/changer-de-compte.md` CA-8), alors `CloneDialog` s'ouvre avec Perso déjà sélectionné, et je peux choisir un autre profil de la liste avant le clic sur Clone (`specs/changer-de-compte.md` CA-9).
- **demarrer-un-depot CA-14** (modifié le 28/11/2026) : Étant donné un profil et une URL renseignés, quand le champ dossier désigne un dossier qui existe et n'est pas vide, alors « The folder is not empty. » suivi du chemin de ce dossier s'affiche sous le champ dossier, et Clone est désactivé avec l'infobulle « The folder is not empty. » (CA-8) ; aucun clone n'est lancé et le contenu du dossier est identique avant et après. Quand je choisis ensuite un dossier absent ou vide, alors le message disparaît et Clone redevient actif.
- **demarrer-un-depot CA-17** (modifié le 28/11/2026) : Étant donné aucun profil, quand j'ouvre `CloneDialog`, alors il affiche « No profile yet » et « Create profile… », et Clone reste désactivé, atténué, avec l'infobulle « Choose a profile. » au survol et au focus clavier (CA-8) ; « Create profile… » ouvre `ProfileSettings` ; après Save du nouveau profil, `CloneDialog` revient avec ce profil sélectionné et l'URL et le dossier déjà saisis conservés ; aucun clone n'est possible sans profil.
- **demarrer-un-depot CA-18** (modifié le 28/11/2026) : Étant donné l'URL `https://github.com/org/app.git` saisie, alors `CloneDialog` affiche « Use git@github.com:org/app.git? », coché par défaut ; coché, le clone utilise l'URL SSH, `git remote get-url origin` renvoie `git@github.com:org/app.git` et seule la clé du profil est présentée (comme CA-11) ; décoché, Clone est désactivé avec l'infobulle « HTTPS cloning is not supported. » (CA-8), et rien n'est cloné ni écrit sur le disque ; recoché, Clone redevient actif si aucune autre raison ne s'applique.
- **demarrer-un-depot CA-26** (ajouté le 28/11/2026) : Étant donné un clone réussi, alors `History` s'ouvre sur le dépôt cloné (CA-15), qui est le résultat visible du clone, et aucun `Toast` de succès ne s'affiche.

## Décisions de l'humain
### Fiche (2026-11-29)
1. Autre hôte que github.com en `https://` : a) message de saisie gardé sous l'URL et infobulle « HTTPS cloning is not supported. » sur Clone (réponse de l'humain)

### Après la revue 1
- Captures non ouvertes par le reviewer (disposition infobulle et message sous le champ dossier) : pris en compte (pour information).
- Message « The folder is not empty. » affiché même si profil ou URL manque : pris en compte (pour information) ; l'infobulle suit l'ordre de CA-8.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Rust `pnpm test:rs -p <crate> [<filtre>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : `pnpm dev:web` (interface sur `http://localhost:1420`, pont de test, dépôts d'exemple)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; nécessaire si une commande Tauri est ajoutée)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), seule source des couleurs
- Conventions : CSS natif, styles propres au composant Svelte ; contrôle désactivé = `aria-disabled`, jamais `disabled` (le focus clavier reste sur le contrôle), infobulle `role="tooltip"` écrite à la main, au survol et au focus, sans bibliothèque (modèle : `src/lib/components/ActionSquare.svelte`) ; `snake_case` en Rust, `camelCase` en TypeScript ; interface en anglais ; commandes Tauri dans `src-tauri/src/commands.rs`, enregistrées dans `src-tauri/src/lib.rs`, logique Git dans le crate `git` ; Conventional Commits en anglais
- Commandes de qualité : `pnpm lint:rs` (= `cargo clippy --workspace --all-targets -- -D warnings`) ; `pnpm lint` (= `eslint .`) ; `pnpm format:check` ; `pnpm test` ; `pnpm e2e` ; `pnpm audit:deps` ; `pnpm tauri build`

## Contexte technique
- `src/lib/components/CloneDialog.svelte` (à toucher) : `ready` dérivé et Clone `disabled={!ready}` à remplacer par une raison unique calculée dans l'ordre profil, URL, dossier, dossier non vide, https, avec `aria-disabled`, atténué (style `button:disabled` actuel à porter sur `[aria-disabled="true"]`), infobulle au survol et au focus, sans texte ajouté ; un clic sur Clone désactivé ne lance rien. Le piège de Tab (`button:not(:disabled)`) doit continuer à atteindre Clone désactivé. Retirer le message `refused` (« Cloning over HTTPS is not supported… ») : https décoché ne se refuse plus au clic. Ajouter le message de saisie « The folder is not empty. » + chemin sous le champ dossier. `Try again` (état erreur) reprend `ready` : garder son comportement. Les props `refusal` et `error` existent (retour de `destinationNotEmpty` après clic) : le message sous le champ vient désormais d'un contrôle avant clic ; garder le refus du cœur comme filet.
- `src/lib/components/CloneDialog.test.ts` (tests existants à mettre à jour : refus https décoché, `refusal` ligne ~331) ; modèle d'infobulle : `src/lib/components/ActionSquare.svelte` (`showTip`, `aria-describedby`, `role="tooltip"`).
- Contrôle « dossier non vide » avant clic : aucune commande ne l'expose aujourd'hui. `crates/git/src/clone.rs` a `Destination::before(destination)` (champ `non_empty`) et `CloneError::DestinationNotEmpty`, appliqués seulement dans `clone_with`. Ajouter une fonction publique dans le crate `git`, une commande Tauri dans `src-tauri/src/commands.rs` (modèle : `get_last_clone_parent`, `#[tauri::command]` + `#[specta::specta]`), l'enregistrer dans `src-tauri/src/lib.rs`, la répondre dans le pont de test `src-tauri/examples/octogit-bridge.rs` (modèle : le bras `"get_last_clone_parent"`), puis `pnpm gen:bindings`. Le contrôle est lecture seule : jamais d'écriture dans le dossier. Dossier inexistant ou vide : pas de message.
- `src/App.svelte` : `cloneDialog` (champs `refusal`, `error`, `busy`, `draft`), `openClone`, `cloneRepository` (`destinationNotEmpty` → `refusal`), `cloneErrorText` ; le clone réussi fait `cloneDialog = null` puis `show(...)` : vérifier qu'aucun `Toast` n'est émis (CA-26), et le couvrir par un test.
- `src/web-bridge.ts` : relais du pont (`choose_folder` rendu par `window.__octogitChosenFolder`) ; vérifier que la nouvelle commande passe.
- Interface : `ux/ecrans/dialogues.md` (ligne `CloneDialog`, états saisie, URL `https://`, dossier non vide, « No profile yet »), maquette `ux/maquettes/welcome.html` section 3 (les états URL `https://` et dossier non vide n'ont pas de maquette) ; `ux/ecrans/welcome.md` ; `ux/ecrans/communs.md` (`Toast`, `RepoPicker`) ; `ux.md`, « Direction visuelle » et principe 7 ; couleurs par tokens existants seulement (`--danger`, `--muted`, `--border`, `--surface-raised`), aucune couleur nouvelle.
- e2e : `e2e/clone.spec.ts` (tests CA-8, CA-14 ligne ~323 qui attend « already exists and is not empty. » après clic, CA-17 ligne ~383, CA-18 lignes ~186 et ~250 qui attendent un refus au clic) à adapter ; helpers `e2e/helpers.ts`.
- Crate `git` : tests dans `crates/git/src/clone.rs` (modèle : test ligne ~537 sur `DestinationNotEmpty`).

## Interface à vérifier
- **Écrans et états** : `CloneDialog` (ouvert depuis `Welcome` et `RepoPicker`) : Clone désactivé avec chaque raison (« Choose a profile. », « Enter a URL. », « Choose a folder. », « The folder is not empty. », « HTTPS cloning is not supported. ») au survol et au focus clavier ; « No profile yet » ; dossier non vide (message et chemin sous le champ) ; URL `https://github.com/…` cochée et décochée ; Clone actif sans infobulle ; clone réussi (`History`, aucun `Toast`)
- **Tailles d'écran** : 1280×720 (fenêtre minimale), 1500×900 (portable en plein écran, ~1 500 px) ; second écran dédié en plein écran, même rendu
- **Adresse** : `http://localhost:1420` lancée par `pnpm dev:web`

## Tests à écrire d'abord
- [ ] demarrer-un-depot CA-8 → Vitest : profil non choisi, Clone `aria-disabled`, infobulle « Choose a profile. » au survol et au focus ; profil choisi et URL vide : « Enter a URL. » même dossier vide ; URL sans dossier : « Choose a folder. » ; tout rempli : Clone actif, aucun `role="tooltip"` ; aucun texte de raison dans le dialogue hors infobulle ; e2e `e2e/clone.spec.ts` sur les tailles du fichier
- [ ] demarrer-un-depot CA-14 → Rust (fonction du crate `git`) : dossier non vide vrai, absent ou vide faux, contenu intact ; Vitest : message « The folder is not empty. » + chemin sous le champ, infobulle identique, disparition au choix d'un dossier vide ; e2e : dossier non vide saisi, message avant tout clic, contenu intact
- [ ] demarrer-un-depot CA-17 → Vitest et e2e : sans profil, « No profile yet », « Create profile… », Clone atténué, infobulle « Choose a profile. » au focus clavier, retour avec profil, URL et dossier gardés
- [ ] demarrer-un-depot CA-18 → Vitest et e2e : https github coché : clone en SSH ; décoché : Clone désactivé, infobulle « HTTPS cloning is not supported. », clic sans effet, rien écrit ; recoché : actif
- [ ] demarrer-un-depot CA-26 → Vitest `App` ou e2e : clone réussi, `History` ouvert, aucun `Toast` dans la page

## Hors périmètre
- État d'erreur « Clone failed: » (message brut, Copy public key, Try again, CA-13) : inchangé, durable dans `CloneDialog`, jamais en `Toast`.
- Progression, annulation, mémorisation du dossier parent, rattachement au profil, écriture de `.git/config` (CA-9 à CA-12, CA-15, CA-16, `specs/proteger-l-identite.md`).
- Désactivation de `RepoPicker` pendant une opération (S-88), `Toast` des autres parcours.
- Aucun nouveau composant `Toast` ni émetteur : le clone ne l'utilise pas.

## Documentation à mettre à jour
- `README.md`, paragraphe **Clone…** (ligne ~32) : « Clone reste désactivé tant qu'un profil, une URL ou un dossier manque » devient Clone atténué avec une seule raison en infobulle dans l'ordre de CA-8 ; remplacer « décochée, le clic sur Clone est refusé avec un message » par Clone désactivé (infobulle « HTTPS cloning is not supported. ») ; dossier non vide : message « The folder is not empty. » + chemin sous le champ avant tout clic, remplace « <dossier> already exists and is not empty. » après clic ; nommer la nouvelle commande ; mentionner l'absence de `Toast` de succès.
- `.env.example` : aucune variable nouvelle ; à jour.
- Rattrapage : aucun retard constaté dans le README ni `.env.example` hors des lignes ci-dessus.

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm e2e`, `pnpm audit:deps`, `pnpm tauri build`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé : tests, lint, build, e2e liés verts ; écarts : prop `onchecknotempty`, struct `CloneFolderArgs` dans le pont, `refusal` gardé comme filet, CA-26 couvert en e2e seulement | — |
| 1 | reviewer | revue 1 : `stories/S-89-revue-1.md` | validé |
| fin | run de fin | `pnpm e2e` complet vert (709 tests) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié) | — |
