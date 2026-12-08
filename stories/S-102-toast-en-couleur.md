# Story S-102 : `Toast` en couleur, quatre types, émetteurs de `synchroniser` rangés par type

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-102-toast-en-couleur.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-102 (tranche valeur 24)
- Critères couverts : `specs/suivre-les-resultats.md` CA-4, CA-18, CA-19 ; `specs/choisir-l-apparence.md` CA-20, CA-22, CA-23 ; `specs/synchroniser.md` CA-29 (tous en évolution)
- Jobs servis : J-3, J-15
- Revue renforcée : non

## Objectif
Le composant `Toast` reçoit son type de l'appelant (succès, neutre, refus ou erreur, hors ligne) et dessine une barre de 4 px à gauche et une icône Lucide de 16 px de la même couleur, sur fond `surface-raised` ; les émetteurs de `synchroniser` sont rangés par type (le classement hors ligne de Pull, Push et du fetch automatique vient avec S-103).

## Critères d'acceptation
- **suivre-les-resultats CA-4** (modifié le 07/12/2026) : Étant donné un `Toast` de refus, d'erreur ou hors ligne, alors il porte un bouton de fermeture, il est encore affiché 12 s après son apparition, et il ne disparaît que par son bouton de fermeture, par Échap (CA-13) ou par « Dismiss all ». Un `Toast` hors ligne est un `Toast` d'erreur : il compte comme tel dans CA-8, CA-9 et CA-12 ; seules sa couleur et son icône diffèrent (CA-18).
- **suivre-les-resultats CA-18** (ajouté le 07/12/2026) : Étant donné un `Toast` de chaque type, dans le thème et la palette actifs, alors tous ont le fond `surface-raised`, et : un succès (Fetch, Pull, Push réussis) porte une barre de 4 px de large sur son bord gauche et une icône de coche de 16 px devant le message, toutes deux en `success` ; un refus d'Octogit ou une erreur de Git, une barre et une icône de croix dans un cercle en `danger` ; un `Toast` hors ligne, une barre et une icône de réseau coupé en `warning` ; « Already up to date. », une icône « info » en `muted` et aucune barre. La barre et l'icône d'un même `Toast` ont toujours la même couleur.
- **suivre-les-resultats CA-19** (ajouté le 07/12/2026) : Étant donné un `Toast` de chacun des quatre types affichés (succès, neutre, refus ou erreur, hors ligne), quand l'affichage est rendu sans couleur (niveaux de gris), alors chaque type se reconnaît à la seule forme de son icône (coche, « info », croix dans un cercle, réseau coupé) : deux types différents n'ont jamais la même icône, et un refus et une erreur ont la même.
- **choisir-l-apparence CA-20** (modifié le 07/12/2026) : Étant donné un `Toast` de chacun des quatre types (succès, neutre, refus ou erreur, hors ligne), alors son icône de 16 px devant le message (coche, « info », croix dans un cercle, réseau coupé) est au même trait de 1,8 px, sans remplissage. (Recopié : seule la phrase du `Toast` ; les phrases sur les boutons d'action, `ThemeSwitch` et `SearchBox` sont déjà tenues.)
- **choisir-l-apparence CA-22** (modifié le 07/12/2026) : Étant donné un `Toast` de chacun des quatre types (succès, neutre, refus ou erreur, hors ligne) affiché sur tout écran, alors son rayon est de 7 px, son ombre est identique à celle des dialogues (ex. `ForcePushDialog`) et son fond est `surface-raised` ; quand je change de thème ou de palette, alors son fond, son texte, sa barre et son icône prennent immédiatement les valeurs de leur token (`surface-raised`, `ink`, `success`, `danger`, `warning`, `muted`) dans la nouvelle apparence, comme le reste de l'interface.
- **choisir-l-apparence CA-23** (modifié le 07/12/2026) : Étant donné chacune des quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non, et un `Toast` de chacun des quatre types, alors le texte du message et, s'il est présent, le lien « Details » atteignent un contraste de 4,5:1 sur `surface-raised`, et l'icône du bouton de fermeture 3:1 ; la barre de 4 px et l'icône en `success` (succès), en `danger` (refus ou erreur) et en `warning` (hors ligne), ainsi que l'icône « info » en `muted` (neutre), atteignent 3:1 sur `surface-raised`. Les types se distinguent sans la couleur par la forme de leur icône (`specs/suivre-les-resultats.md` CA-19), pas par la barre.
- **synchroniser CA-29** (modifié le 07/12/2026) : Étant donné un `Toast` de ce parcours, alors son type est : succès (`success`, coche) pour Fetch, Pull et Push réussis (CA-3, CA-4, CA-6, CA-11, CA-13, CA-14, CA-17) ; neutre (icône « info » en `muted`, sans barre) pour « Already up to date. » (CA-28) ; refus ou erreur (`danger`, croix dans un cercle) pour CA-5, CA-9, CA-15 et l'échec de CA-20 hors coupure réseau ; hors ligne (`warning`, réseau coupé) pour l'échec de CA-20 faute de réseau. Couleur et icône de chaque type : `specs/suivre-les-resultats.md`, CA-18, CA-19. Un `Toast` de succès ou neutre porte un bouton de fermeture et disparaît seul entre 8 et 12 s après son apparition. Un `Toast` de refus, d'erreur ou hors ligne est encore affiché 12 s après son apparition et ne disparaît pas seul (`specs/suivre-les-resultats.md`, CA-4). (Dans cette story : tous les types sauf le classement hors ligne des échecs réseau de fetch, pull et push, repris par S-103.)

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]`
- Environnement local : `pnpm dev:web`
- Fichiers générés : aucun (aucun changement de contrat Rust ; `src/lib/bindings.ts` ne s'édite jamais à la main)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), aucun token nouveau : `success`, `danger`, `warning`, `muted`, `surface-raised`
- Conventions : composant Svelte écrit à la main dans `src/lib/components/`, sans bibliothèque ; icônes Lucide (`@lucide/svelte/icons/<nom>`), trait 1,8 px, 16 px, sans remplissage : `circle-check` (succès), `circle-x` (refus ou erreur), `wifi-off` (hors ligne), `info` (neutre) ; `check` reste réservé au statut « résolu » ; type du `Toast` passé par l'appelant, qui choisit barre, icône et token ; le type hors ligne suit les règles d'un `Toast` d'erreur (pile, « Dismiss all », annonce immédiate) ; texte ≥ 12 px, jamais d'information par la couleur seule ; noms en anglais, `camelCase` en TypeScript

## Contexte technique
- Spécifications : `specs/suivre-les-resultats.md` (validée le 28/11/2026, révision du 07/12/2026 validée), `specs/choisir-l-apparence.md` (validée, révision du 07/12/2026), `specs/synchroniser.md` (validée, révision du 07/12/2026). Dépendances S-77 (composant `Toast`) et S-92 : livrées.
- Interface : `ux/ecrans/communs.md`, ligne `Toast`, « Couleur et icône » : fond `surface-raised` inchangé ; barre de 4 px sur le bord gauche et icône de 16 px devant le message, de la même couleur ; succès `success` coche ; refus et erreur `danger` croix dans un cercle ; hors ligne `warning` réseau coupé, reste jusqu'à fermeture ; « Already up to date. » neutre : icône « info » en `muted`, sans barre. `ux/tokens.md`, puce `Toast` ; `ux.md`, « Icônes » et « Direction visuelle ». Maquette `ux/maquettes/history.html`, section 9 : en gris (basse fidélité), les couleurs se lisent dans `communs.md` et `tokens.md`.
- `src/lib/toasts.svelte.ts` : type actuel `ToastVariant = "simple" | "error"`, `emit({ variant, text, details? })`, fusion des identiques par variante et texte, limite de 5 qui retire d'abord les simples. À remplacer par les quatre types passés par l'appelant (succès, neutre, refus ou erreur, hors ligne). Durée de 10 s et limite de 5 : succès et neutre (ex-« simple ») ; refus ou erreur et hors ligne ne partent jamais seuls, ne sont jamais retirés par la limite, comptent pour « Dismiss all » (à partir de 3) et pour l'annonce `assertive`. Fusion « ×n » : même type et même texte.
- `src/lib/components/Toast.svelte` : aujourd'hui `class:error` avec `border-left: 4px solid var(--danger)` ; le remplacer par barre et icône selon le type (barre absente pour le neutre). `ToastLayer.svelte` (zone `aria-live`, polie pour un simple, immédiate pour un refus ou une erreur : le hors ligne est immédiat aussi). Tests existants : `src/lib/components/Toast.test.ts` (38 occurrences de `variant`, à adapter), `e2e/toast.spec.ts`.
- Émetteurs dans `src/App.svelte` (tous passent par `emit`) : `Fetched all remotes.` (ligne ~1181) succès ; échec de Fetch All (~1175) erreur, la `kind` `offline` reste inchangée ici (S-103) ; `pull` (~1134) : succès « Pulled … from … », neutre « Already up to date. » ; Push publié (~990) et Force push (~1054) succès ; `emitGitError` (~895) et les refus ou échecs de Pull et Push : erreur ; `integrate` (~1286) « Already up to date. » : neutre (ux `communs.md` : « Already up to date. » neutre sur tout écran). Les autres émetteurs de `variant: "error"` (`CommitDetail.svelte`, `IdentityMismatch.svelte`, `ProfileBadge.svelte`, `ProfileForm.svelte`, `WorkingChanges.svelte`, `ConflictResolver.svelte`, `History.svelte`, `ProfileSettings.svelte`, `App.svelte` lignes ~181, ~618, ~1624) deviennent le type refus ou erreur, sans autre changement.
- Contraste : `src/lib/styles/contrast.test.ts` (ligne ~139, test « choisir-l-apparence CA-23 ») : ajouter `success` et `warning` (barre et icône, 3:1) et `muted` (icône « info », 3:1) sur `surface-raised`, `danger` déjà présent, quatre combinaisons.
- Hors ligne : le type existe et se teste dans `Toast.test.ts` ; aucun émetteur ne l'utilise avant S-103 (marqueurs de `crates/git/src/fetch.rs`, `kind` des vues d'échec de Pull et Push).
- Mémoire des fiches : aucun point « reporter vers S-102 » dans les fiches existantes.

## Interface à vérifier
- **Écrans et états** : `History` : `Toast` de succès (Fetch All, Pull, Push réussis), neutre (« Already up to date. », sans barre), refus ou erreur (Pull refusé « Branch has diverged… », erreur de Git avec « Details » ouvert) ; un `Toast` de type hors ligne (composant seul, au Vitest : aucun émetteur avant S-103) ; pile mêlant les types, « ×n », « Dismiss all » avec 3 refus ou erreurs ; rendu en niveaux de gris (icônes distinctes) ; les quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non.
- **Tailles d'écran** : 1500×900 (portable, plein écran) ; 1920×1080 (second écran dédié) ; 1280×720 (minimum de fenêtre)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`, ou `OCTOGIT_PORT` de `.env.local` dans un worktree)

## Tests à écrire d'abord
- [ ] suivre-les-resultats CA-4 → Vitest (`Toast.test.ts`, minuterie simulée) : un `Toast` hors ligne encore là à 12 s, fermé par son bouton, Échap ou « Dismiss all » seulement ; il compte comme erreur (limite de 5 jamais retiré, « Dismiss all » dès 3 avec des refus et des erreurs mêlés, annonce `assertive`)
- [ ] suivre-les-resultats CA-18 → Vitest : barre de 4 px et icône de 16 px de la même couleur par type (`success`, `danger`, `warning`), neutre en `muted` sans barre, fond `surface-raised` pour les quatre ; barre et icône de même token
- [ ] suivre-les-resultats CA-19 → Vitest : les quatre icônes (`circle-check`, `info`, `circle-x`, `wifi-off`) sont deux à deux distinctes ; refus et erreur ont la même
- [ ] choisir-l-apparence CA-20 → Vitest : icône de 16 px, trait de 1,8 px, sans remplissage, pour chaque type
- [ ] choisir-l-apparence CA-22 → Vitest : rayon 7 px, ombre, fond `surface-raised` pour chaque type ; changement de thème et de palette sans rechargement (tokens)
- [ ] choisir-l-apparence CA-23 → Vitest (`contrast.test.ts`) : 3:1 de `success`, `danger`, `warning` et `muted` sur `surface-raised`, 4,5:1 message et « Details », 3:1 fermeture, quatre combinaisons
- [ ] synchroniser CA-29 → e2e (`e2e/sync.spec.ts`, `e2e/pull.spec.ts`, `e2e/push.spec.ts`, `e2e/toast.spec.ts`) : Fetch All, Pull et Push réussis en succès (coche, barre `success`), « Already up to date. » neutre (icône « info », pas de barre), Pull refusé (divergence, modifications non commitées) et erreur de Git en refus ou erreur ; succès et neutre partent seuls entre 8 et 12 s, refus et erreur restent après 12 s ; « Already up to date. » d'un merge ou d'un rebase (`e2e/integrate.spec.ts`) neutre aussi

## Hors périmètre
- Classement hors ligne des échecs réseau de fetch, pull et push, `OFFLINE_MARKERS`, `kind` `offline` / `failed`, fetch automatique : S-103. `FetchStatus` « offline » inchangé.
- Tout nouveau `Toast` de succès (aucun ajouté : principe 7 de `ux.md`) ; tout changement de texte, de durée ou de comportement commun (pile, « Dismiss all », « ×n », focus, `aria-live`).
- Nouveau token ou nouvelle couleur ; contrat Rust, `bindings.ts`, crates `git` et `app`.
- Action d'annulation (Undo) ; bibliothèque de toasts.

## Documentation à mettre à jour
- `README.md` : les sections qui décrivent des `Toast` (« Fetch automatique », « Push », « Profils », « Graphe de `History` ») parlent de « `Toast` simple » ou « d'erreur » : ajouter une phrase commune (dans « Fetch automatique », où `Toast` apparaît en premier) sur les quatre types, leur barre et leur icône (coche `success`, « info » `muted` sans barre pour « Already up to date. », croix dans un cercle `danger`, réseau coupé `warning` ; le type hors ligne est prêt, ses émetteurs viennent avec S-103), et que l'icône porte le sens sans la couleur.
- `.env.example` : aucune variable ajoutée ; l'état actuel (`OCTOGIT_DATA_DIR`, `OCTOGIT_SSH_DIR`, `OCTOGIT_PORT`, paramètres d'adresse de test) est à jour, aucun rattrapage constaté.
- Rattrapage README : aucun retard constaté sur le lancement et les commandes de qualité (`pnpm lint:rs` et `pnpm lint` séparés, section « Commandes de qualité »).

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (`e2e/toast.spec.ts`, `e2e/sync.spec.ts`, `e2e/pull.spec.ts`, `e2e/push.spec.ts`, `e2e/integrate.spec.ts`, `e2e/git-errors.spec.ts`)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `21b39a6`   <!-- Noté par /story avant le premier passage. En parallèle, sans objet : l'agent calcule git merge-base dans le worktree. -->

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé ; format:check rouge sur `notes-production.md` seul (préexistant), formaté par le runner | — |
| 1 | reviewer | revue 1 : validé, 3 mineurs | validé |
| 2 | dev | terminé (commentaires), tout vert | — |
| 2 | reviewer | revue 2 : validé, mineurs levés ou tranchés | validé |
| fin | runner | `pnpm e2e` : 787 passés, 2 échecs (`e2e/branch-remote-delete.spec.ts:271`, `e2e/identity-gestures.spec.ts:153`) : `/^No profile/` ne correspond plus, le texte du `<li>` a des espaces devant (`"  No profile    "`) depuis l'icône. Cause dans le diff : passage 3 de `dev`. `pnpm audit:deps` non lancé (aucun verrou changé). | — |
| 3 | dev | terminé : balisage de `Toast.svelte` collé, plus d'espace en tête ; 84 e2e liés verts | — |
| 3 | reviewer | revue 3 : validé, 1 mineur | validé |
| fin | runner | `pnpm e2e` (2e run) : 788 passés, 1 échec `e2e/wip-node.spec.ts:169` (1280x720). Relancé seul : échecs variables d'un run à l'autre (112 et 169, 1280x720 et 1500x900), y compris sur la base sans le diff de la story (stash) : test instable préexistant (géométrie de lanes du WIP, S-101), hors Toast. `pnpm audit:deps` non lancé (aucun verrou changé). | — |

## Décisions de l'humain
### Après la revue 1
- Mineur 1 (commentaires « simple » / « d'erreur » dans `toasts.svelte.ts`, `ToastLayer.svelte`) : traiter (d'office), passage 2.
- Mineur 2 (`README.md:110`, « Un `Toast` quatre types ») : traiter (d'office), passage 2.
- Mineur 3 (ligne vide de `notes-production.md`) : non traité (d'office) : produite par Prettier, requise par `pnpm format:check` (rouge avant, sans rapport avec la story).

### Après la revue 3
- Mineur (balisage collé de `Toast.svelte:47-67`, peu lisible, produit par Prettier) : non traité (plafond) ; décision de l'humain du 08/12/2026, option a : conserver tel quel.
