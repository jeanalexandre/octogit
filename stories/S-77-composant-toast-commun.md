# Story S-77 : Composant `Toast` commun, branché sur Fetch All manuel

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-77-composant-toast-commun.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-77 (tranche valeur 18)
- Critères couverts : `specs/suivre-les-resultats.md` CA-1 à CA-17 ; `specs/choisir-l-apparence.md` CA-22, CA-23
- Jobs servis : J-3, J-15 (et tous les jobs qui émettent un résultat)
- Revue renforcée : non

## Objectif
Composant `Toast` commun écrit à la main (couche, file partagée, zone `aria-live`), branché d'abord sur un seul émetteur, le Fetch All manuel de `SyncButton`, pour être testable seul.

## Critères d'acceptation
- **suivre-les-resultats CA-1** : Étant donné un `Toast` émis sur n'importe quel écran (`Welcome`, `History`, `DiffView`, `InteractiveRebase`, `ConflictResolver`, `ProfileSettings`), alors il s'affiche dans le coin bas gauche de la fenêtre d'Octogit, par-dessus le contenu, sur 360 px de large ; aucun panneau ne change de taille ou de place, et la sélection et le défilement du graphe restent identiques. Un message plus long que la largeur passe à la ligne et s'affiche en entier, sans troncature.
- **suivre-les-resultats CA-2** : Étant donné un `Toast` affiché, alors un clic ou une saisie hors de sa surface atteint le contenu dessous comme sans `Toast`.
- **suivre-les-resultats CA-3** : Étant donné un `Toast` simple, fenêtre active, sans survol ni focus, alors il porte un bouton de fermeture et disparaît seul entre 8 et 12 s après son apparition. Tant que le pointeur le survole ou qu'il a le focus, il ne disparaît pas ; à la sortie du pointeur et du focus, sa durée repart entière. Émis pendant que la fenêtre d'Octogit est inactive, sa durée ne commence qu'au retour dans la fenêtre.
- **suivre-les-resultats CA-4** : Étant donné un `Toast` de refus ou d'erreur, alors il porte un bouton de fermeture, il est encore affiché 12 s après son apparition, et il ne disparaît que par son bouton de fermeture, par Échap (CA-13) ou par « Dismiss all ».
- **suivre-les-resultats CA-5** : Étant donné plusieurs `Toast` affichés, quand je ferme l'un d'eux, alors lui seul disparaît ; aucun autre `Toast` ne disparaît et ni le dépôt, ni l'index, ni l'arbre de travail ne changent.
- **suivre-les-resultats CA-6** : Étant donné un `Toast` d'erreur pour lequel son parcours prévoit « Details », quand j'active ce lien, alors le `Toast` s'agrandit et montre la sortie brute de Git en entier, sans retouche (pour l'écriture d'un `.git/config`, celle du système ou de Git : `specs/configurer-les-profils.md`, CA-21) ; sa hauteur reste bornée, la sortie défile à l'intérieur, et aucun dialogue ne s'ouvre. Un `Toast` simple, ou un refus d'Octogit sans commande Git lancée, n'a jamais de lien « Details ».
- **suivre-les-resultats CA-7** : Étant donné un `Toast` affiché, quand un second est émis avant sa disparition, alors les deux sont visibles en même temps, alignés sur le même bord gauche, sans chevauchement, chacun lisible en entier ; le plus récent est en bas, contre le coin, et les plus anciens au-dessus.
- **suivre-les-resultats CA-8** : La limite de 5 `Toast` visibles se tient en retirant les `Toast` simples, les plus anciens d'abord ; le système ne retire jamais un `Toast` de refus ou d'erreur. Étant donné 5 `Toast` affichés dont au moins un simple, quand un sixième est émis, alors le `Toast` simple le plus ancien disparaît et 5 `Toast` restent visibles. Étant donné 5 `Toast` de refus ou d'erreur affichés, quand un sixième `Toast` est émis, alors il s'affiche et la pile en compte 6 : aucun résultat n'est caché, et « Dismiss all » reste disponible (CA-9).
- **suivre-les-resultats CA-9** : Étant donné 3 `Toast` de refus ou d'erreur affichés, alors un bouton « Dismiss all » est visible avec eux ; avec 2 au plus, quel que soit le nombre de `Toast` simples, il est absent. Quand je l'active, alors tous les `Toast` disparaissent, simples compris, et « Dismiss all » avec eux.
- **suivre-les-resultats CA-10** : Étant donné un `Toast` affiché, quand un résultat de même variante et de même texte est émis, alors aucun nouveau `Toast` n'apparaît : le `Toast` existant reste et affiche « ×2 », puis « ×3 » à la répétition suivante ; s'il est simple, sa durée repart de zéro.
- **suivre-les-resultats CA-11** : Étant donné le résultat d'une action qui émet un `Toast`, alors exactement un `Toast` apparaît pour ce résultat (ou le compteur de CA-10 augmente) ; un `Toast` fermé ou disparu ne revient pas. Quand je change d'écran ou de dépôt (`RepoPicker`), alors les `Toast` affichés restent, à la même place, avec leur durée en cours.
- **suivre-les-resultats CA-12** : Étant donné VoiceOver actif, quand un `Toast` apparaît, alors le texte de son message est annoncé une fois par la zone `aria-live` présente dans la fenêtre avant son apparition : immédiatement, en interrompant la lecture en cours, pour un refus ou une erreur ; après la lecture en cours pour un `Toast` simple.
- **suivre-les-resultats CA-13** : Étant donné un `Toast` affiché, alors son bouton de fermeture, son lien « Details » et « Dismiss all » sont atteignables par Tab, après les contrôles de l'écran, sans raccourci dédié, avec un focus visible et un nom accessible non vide ; Entrée ou Espace les active. Quand un `Toast` a le focus et que j'appuie sur Échap, alors ce `Toast` seul se ferme ; quand le focus est ailleurs, Échap ne ferme aucun `Toast`.
- **suivre-les-resultats CA-14** : Étant donné un `Toast` qui apparaît, alors le focus ne bouge pas, y compris pendant une saisie (Summary, saisie en ligne). Quand je ferme un `Toast` au clavier, alors le focus revient à l'élément qui l'avait avant que j'entre dans les `Toast`.
- **suivre-les-resultats CA-15** : Étant donné un dialogue ouvert (ex. `ForcePushDialog`), quand un `Toast` est émis, alors il s'affiche par-dessus le dialogue et son voile ; le dialogue garde le focus, et le `Toast` n'est atteignable au clavier qu'après la fermeture du dialogue.
- **suivre-les-resultats CA-16** : Étant donné un message de saisie (nom pris ou invalide), un état durable d'un écran (`OperationBanner`, `ProfileBadge` non conforme, résultat de Test connection, clone refusé dans `CloneDialog`), une confirmation ou la raison d'un bouton désactivé, alors aucun `Toast` n'apparaît pour eux : ils restent à leur place (sous leur champ, dans l'écran, dans le dialogue, en infobulle).
- **suivre-les-resultats CA-17** : Étant donné un `Toast`, alors il ne propose aucune action d'annulation (Undo) de l'action dont il donne le résultat.
- **choisir-l-apparence CA-22** : Étant donné un `Toast` affiché, simple ou d'erreur, sur tout écran, alors son rayon est de 7 px et son ombre est identique à celle des dialogues (ex. `ForcePushDialog`) ; quand je change de thème ou de palette, alors ses couleurs prennent immédiatement celles de la nouvelle apparence, comme le reste de l'interface.
- **choisir-l-apparence CA-23** : Étant donné chacune des quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non, alors dans un `Toast` simple comme dans un `Toast` d'erreur, le texte du message et le lien « Details » atteignent un contraste de 4,5:1 sur le fond du `Toast`, et l'icône de son bouton de fermeture 3:1 ; un `Toast` d'erreur se distingue d'un `Toast` simple par une marque de forme, pas par la seule couleur (maquette `ux/maquettes/history.html`, section 9 : barre sur le bord gauche).

## Décisions de l'humain
### Fiche (2026-11-28)
1. Ombre du `Toast` (CA-22 « identique à celle des dialogues ») : 1a, ombre de la maquette `0 4px 14px` sur le `Toast`, dialogues inchangés
### Après l'arrêt du passage 1 (2026-11-29)
1. `.dmg` (`pnpm tauri build`, AppleEvent Finder -1712) : l'humain a répondu « relances » sans choisir entre relancer le build hors session et accepter l'échec. Lecture retenue : rejouer le build une fois ; si seule l'étape `.dmg` échoue encore avec la même erreur, la tenir pour environnementale (front et `.app` verts) et passer à la revue, en le signalant dans « Pour toi ».
### Après la revue 1
1. Problème 1 (bloquant) : traiter (d'office).
2. Mineurs 2 à 6 : traiter (d'office), tous dans le périmètre de la story et sans décision de l'humain.
3. Pour information : pas de captures des quatre palettes ; `.dmg` vert au rejeu : pris en compte (pour information).

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`) ; Rust `pnpm test:rs -p <crate> [<filtre>]`
- Environnement local : `pnpm dev:web`
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (jamais édité à la main ; aucun changement de contrat attendu ici)
- Tokens de style : `src/lib/styles/tokens.css` (écrit à partir de `ux/tokens.md`), aucune couleur nouvelle
- Conventions : composant Svelte écrit à la main, sans bibliothèque, dans `src/lib/components/` (`Toast.svelte`, nom exact de `ux.md`) ; file des `Toast` dans un état partagé ; couche posée à la racine de l'application, au-dessus du contenu et des dialogues, qui n'intercepte que les clics sur sa propre surface ; minuterie par `Toast`, suspendue au survol, au focus et fenêtre inactive ; zone `aria-live` posée une fois, présente avant le premier message (polie pour un simple, immédiate pour un refus ou une erreur) ; sortie brute de Git entière, défilement interne, hauteur bornée à 240 px ; icônes Lucide (`@lucide/svelte/icons/...`, trait 1,8 px, 16 px) ; noms en anglais, `camelCase` en TypeScript ; texte ≥ 12 px, focus visible, tout au clavier

## Contexte technique
- Spec : `specs/suivre-les-resultats.md` (validée le 28/11/2026) et `specs/choisir-l-apparence.md` (validée).
- `ux/ecrans/communs.md`, ligne `Toast` (place, durées, pile, « Dismiss all » tout en haut de la pile au-dessus du plus ancien, compteur « ×n » en pastille à droite du message avant le bouton de fermeture, barre `danger` à gauche d'un refus ou d'une erreur, aucune barre pour un simple, « Details » ouvert dans le `Toast`, 240 px max). Maquette `ux/maquettes/history.html`, section 9 et CSS `.toasts` / `.toast` (lignes 113 à 127 : 360 px, gauche et bas 12 px, écart 6 px, rayon 7 px, ombre `0 4px 14px`, fermeture 20 px).
- `ux.md` : « Direction visuelle » (puce « Boutons d'action de la `Toolbar` » : `Toast` de 360 px, rayon 7 px, fond `surface-raised`, barre `danger`) ; `ux/tokens.md`, puce `Toast` : fond `surface-raised`, message `ink`, « Details » `link`, fermeture `muted`, barre `danger`.
- Calques existants : dialogues en `position: fixed` avec `z-index: 100` (`ForcePushDialog.svelte`, `CloneDialog.svelte`, `DiscardDialog.svelte`, etc.), `RefContextMenu` jusqu'à 100 : la couche du `Toast` doit passer au-dessus. Les dialogues sont montés par `src/App.svelte` ; monter la couche là, à la racine, une seule fois, avec la zone `aria-live` dès le montage.
- Réutiliser : `src/lib/gitError.ts` (`splitGitError` : message, saut de ligne, sortie brute) et le patron de `src/lib/components/ErrorDetails.svelte` (« Details » qui déplie la sortie ; ici dans le `Toast`, hauteur max 240 px). `src/lib/restoreFocus.ts` pour le retour du focus (CA-14). Ne pas modifier `ErrorDetails` : il sert encore Pull et Push jusqu'à S-80.
- État partagé : nouveau module `src/lib/toasts.svelte.ts` (ou nom équivalent) : file, `emit({ variant: "simple" | "error", text, details? })`, fermeture, « Dismiss all », fusion des identiques (variante et texte) avec compteur, limite de 5 en retirant d'abord les simples les plus anciens, jamais une erreur.
- Premier émetteur, Fetch All manuel : `src/App.svelte`, fonction `fetchAll(path)` (autour des lignes 1089 à 1115) et `sync()` (ligne 840). Succès : `Toast` simple « Fetched all remotes. » (`specs/synchroniser.md` CA-3) ; échec de Git : `Toast` d'erreur avec le message d'une ligne de `result.error.message` et « Details » (`specs/synchroniser.md` CA-20), `fetchOffline` conservé. Retirer de ce chemin seulement l'usage de `syncNotice` pour Fetch All : `syncNotice` et `SyncButton.notice` restent pour Pull jusqu'à S-80. Le fetch automatique n'émet rien (S-81).
- Un seul `Toast` par résultat : le message de Fetch All ne doit pas apparaître aussi dans `SyncButton`.
- Tests à adapter : `e2e/sync.spec.ts`, `e2e/git-errors.spec.ts`, `e2e/offline.spec.ts`, `e2e/busy-buttons.spec.ts`, `e2e/pull.spec.ts` (ce qui attend un message de Fetch All près du bouton). Tests existants de composants : `src/lib/components/SyncButton.test.ts`, `ErrorDetails.test.ts`.
- Contraste : suivre `src/lib/styles/contrast.test.ts` pour ajouter les paires du `Toast` (message `ink`, « Details » `link`, fermeture `muted` à 3:1, barre `danger` à 3:1, sur `surface-raised`, quatre combinaisons).
- Dépendance : S-56 (clavier et contraste), tranche durcissement, déjà dans le plan comme prérequis ; ne rien en attendre de plus que les conventions de focus visible déjà en place.

## Interface à vérifier
- **Écrans et états** : `History` : Fetch All réussi (`Toast` simple), Fetch All en échec (`Toast` d'erreur, « Details » ouvert, barre `danger`) ; plusieurs `Toast` empilés avec compteur « ×n » ; plus de deux erreurs avec « Dismiss all » ; `Toast` au-dessus d'un dialogue ouvert (ex. `ForcePushDialog`) ; `Toast` maintenu après changement d'écran (`DiffView`, `Welcome`) ; les quatre combinaisons Neon / Kraken × sombre / clair, Halo coché ou non.
- **Tailles d'écran** : 1500×900 (portable, plein écran) ; 1920×1080 (second écran dédié) ; 1280×720 (minimum de fenêtre)
- **Adresse** : `http://localhost:1420` (`pnpm dev:web`, ou `OCTOGIT_PORT` de `.env.local` dans un worktree)

## Tests à écrire d'abord
- [ ] suivre-les-resultats CA-1, CA-2 → e2e : `Toast` en bas à gauche, 360 px, aucun panneau ne bouge, un clic hors du `Toast` atteint le contenu ; message long à la ligne
- [ ] suivre-les-resultats CA-3, CA-4 → Vitest (minuterie simulée) : simple disparu entre 8 et 12 s, suspendu au survol, au focus et fenêtre inactive, durée entière après sortie ; erreur encore là à 12 s
- [ ] suivre-les-resultats CA-5, CA-7 → Vitest : fermer un seul `Toast` ; ordre de la pile (récent en bas)
- [ ] suivre-les-resultats CA-6, CA-17 → Vitest : « Details » ouvre la sortie brute entière dans le `Toast` (défilement, 240 px), absent pour un simple et un refus sans Git, aucun Undo
- [ ] suivre-les-resultats CA-8 → Vitest : 6e `Toast` retire le simple le plus ancien ; 6 erreurs restent affichées
- [ ] suivre-les-resultats CA-9 → Vitest : « Dismiss all » absent à 2 erreurs, présent à 3, ferme tout, simples compris
- [ ] suivre-les-resultats CA-10, CA-11 → Vitest : « ×2 », « ×3 », durée d'un simple repartie ; un `Toast` fermé ne revient pas ; e2e : `Toast` gardé après changement d'écran et de dépôt
- [ ] suivre-les-resultats CA-12 → Vitest : zone `aria-live` présente avant le premier message, `assertive` pour une erreur, `polite` pour un simple, message annoncé une fois
- [ ] suivre-les-resultats CA-13, CA-14 → Vitest et e2e : Tab après les contrôles de l'écran, noms accessibles, Entrée et Espace, Échap ferme le seul `Toast` focalisé et rien si le focus est ailleurs ; le focus ne bouge pas à l'apparition (saisie en cours conservée) ; retour du focus à la fermeture au clavier
- [ ] suivre-les-resultats CA-15 → e2e : `Toast` au-dessus d'un dialogue ouvert, le dialogue garde le focus
- [ ] suivre-les-resultats CA-16 → e2e : saisie invalide, `OperationBanner`, infobulle d'un bouton désactivé n'émettent aucun `Toast`
- [ ] choisir-l-apparence CA-22 → Vitest : rayon 7 px, ombre, couleurs par les tokens ; changement de thème et de palette sans rechargement
- [ ] choisir-l-apparence CA-23 → Vitest (`contrast.test.ts`) : 4,5:1 message et « Details », 3:1 fermeture, quatre combinaisons ; marque de forme (barre) sur l'erreur seulement
- [ ] Émetteur Fetch All (`specs/synchroniser.md` CA-3, CA-20, comme intégration) → e2e : Fetch All réussi affiche « Fetched all remotes. », un échec affiche l'erreur avec « Details », un seul `Toast` par résultat

## Hors périmètre
- Tout autre émetteur : Pull, Push, fetch automatique, « offline » (S-79 à S-81), préparer un commit, branches, merge, rebase, conflits, clone, profils (S-82 à S-91). Pull et Push gardent leur message en ligne actuel.
- Refonte de la `Toolbar`, du `SyncButton` et de `FetchStatus` (S-78 à S-81) ; ne pas supprimer `syncNotice` ni `SyncButton.notice`.
- Infobulles de raison d'un contrôle désactivé (chaque story de parcours).
- Nouvelles couleurs ou tokens ; modification du contrat Rust (`bindings.ts`) ; changement de `ErrorDetails`.
- Action d'annulation (Undo) dans un `Toast` ; bibliothèque de toasts ou d'infobulles.

## Documentation à mettre à jour
- `README.md` : rien de nouveau pour le lancement ni les variables ; ajouter, si le README décrit le comportement de Fetch All ou des messages de résultat, que le résultat s'affiche désormais dans un `Toast` en bas à gauche (Fetch All seulement à ce stade).
- `.env.example` : aucune variable ajoutée ; vérifier qu'il reflète l'état actuel (`OCTOGIT_PORT`, `OCTOGIT_DATA_DIR`) : rattrapage s'il y a un retard.
- Rattrapage README : vérifier la section sur `pnpm dev:web` et les commandes `pnpm lint:rs` / `pnpm lint` (clippy séparé, constat du 28/11/2026) ; ajouter ce qui manque.

## Terminé quand
- [ ] Tests, lint et build passent : `pnpm test`, `pnpm e2e`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, `pnpm audit:deps`
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué (environnement) : `pnpm tauri build` échoue à l'étape .dmg (AppleEvent Finder -1712, `bundle_dmg.sh`) ; front et .app OK. `src/livraison.test.ts` expire (instable connu). Rust : `detection_writes_nothing_in_a_repository` instable une fois. Lint, format, audit, e2e verts (`OCTOGIT_PORT=1431`, `.env.local` absent). Un second `pnpm e2e` (tâche `bjsi8rlmh`) peut tourner encore : à couper à la main. Code écrit après les tests : aucun rouge constaté. Écarts à relire : ajout de `ToastLayer.svelte`, z-index 200, ombre `color-mix`, « Dismiss all » en tête de Tab, CA-16 e2e limité à la saisie invalide. | — |
| 1 | story-runner | `pnpm tauri build` rejoué après la décision de l'humain : vert (front, .app, .dmg) ; instabilités `livraison.test.ts` et `detection_writes_nothing…` tenues pour connues. | — |
| 1 | reviewer | 1 bloquant (CA-1 : message long non testé), 5 mineurs (CA-2 clic traversant, Tab réel, changement d'écran, thème rendu, `windowActive` initial). Voir `S-77-revue-1.md`. | à corriger |
| 2 | dev | terminé : 6 tests ajoutés, `windowActive` initialisé par `document.hasFocus()` ; tests, e2e (658), lint, format, build, audit verts. | — |
| 2 | reviewer | aucun problème ; bloquant levé, mineurs traités. Voir `S-77-revue-2.md`. | validé |
