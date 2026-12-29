# Spec : Utiliser les worktrees

> Fichier : `docs/specs/utiliser-les-worktrees.md`. Écrit à partir de l'issue #169.

## Objectif
Un dépôt a plusieurs worktrees, créés au terminal ou par un agent. Dans `History`, je vois lesquels existent et quelle branche chacun occupe, et je passe de l'un à l'autre dans la même fenêtre, sans terminal. Aucun geste ne déplace ni ne supprime une branche sous un autre worktree, et l'identité reste celle du dépôt.
- Jobs servis : J-23

## Périmètre
- **Inclus :** section Worktrees de `BranchSidebar` ; icône d'arbre sur la `RefLabel` d'une branche occupée par un autre worktree ; étiquette d'un worktree en HEAD détachée ; « Open worktree » (double-clic, Entrée, `RefContextMenu`) ; gestes de checkout, « Delete local », merge et rebase sur une branche occupée ; profil et Recent d'un worktree ; dossier disparu ; worktree ajouté ou retiré au terminal.
- **Exclu :**
  - Suppression d'un worktree depuis Octogit.
  - Création, déplacement et verrouillage d'un worktree (non-objectifs) ; ouverture dans une seconde fenêtre ; nombre de fichiers modifiés par worktree dans la section.
  - Branche en cours de rebase dans un autre worktree : sa HEAD est détachée, la branche n'est pas marquée occupée. Git refuse lui-même son checkout et sa suppression.

## Critères d'acceptation
- **CA-1** : `BranchSidebar` a une section « Worktrees », juste après Local. Elle liste le worktree principal, puis les autres par ordre alphabétique : nom du dossier, branche (ou SHA abrégé si HEAD est détachée), chemin complet en infobulle. Le worktree ouvert est marqué comme courant. Sans autre worktree que le principal, seul l'en-tête s'affiche (« Worktrees · 0 »). La section se replie, se redimensionne et a son icône (un arbre) dans la bande, comme les autres. Un dépôt bare n'a pas de worktree principal : seuls ses worktrees liés sont listés.
- **CA-2** : Dans le graphe, la `RefLabel` d'une branche occupée par un autre worktree que celui ouvert porte une icône d'arbre à la place de l'icône de branche locale. Son infobulle et son nom accessible disent « Checked out in worktree slot-1 ». La branche courante du worktree ouvert garde l'icône ◎.
- **CA-3** : Un worktree en HEAD détachée a sur son commit une étiquette à icône d'arbre, au nom de son dossier, avec son chemin en infobulle ; ce commit est dans le graphe même si aucune ref ne le porte. L'étiquette vient après celles des branches locales du même commit. Elle ne propose aucune action de branche : ni sélection comme branche qui reçoit, ni checkout, ni autre entrée de menu qu'« Open worktree ». Un dépôt sans worktree lié n'en a pas, même en HEAD détachée.
- **CA-4** : Un double-clic sur cette étiquette ou sur la ligne de la section, ou « Open worktree » au clic droit, affiche ce worktree dans `History`, dans la même fenêtre : sa branche ou son commit (sélectionné si l'arbre est propre, sous le WIP sinon), ses modifications. On revient au worktree principal de la même façon. « Open worktree » est désactivé sur le worktree ouvert (« This worktree is already open. ») et pendant une opération en cours (« Operation in progress. »), raison en infobulle. Commit, Stash, Fetch et Push fonctionnent dans un worktree lié, et ce qui y change au terminal, index compris, s'affiche comme dans le principal.
- **CA-5** : Pour une branche occupée par un autre worktree, tous les gestes de checkout (double-clic, sélecteur de la `Toolbar`, menu, `CommitDetail`) ouvrent ce worktree ; le menu affiche « Open worktree » à la place de Checkout. Même effet pour une `origin/…` dont la branche locale de même nom est occupée, sans déplacer cette branche.
- **CA-6** : « Delete local » est désactivé sur une branche occupée, avec l'infobulle « Checked out in worktree slot-1. ». Un merge ou un rebase qui devrait d'abord basculer sur une branche occupée est refusé par un `Toast` au même texte, sans rien modifier (la branche courante, même présente dans un second worktree par `git worktree add -f`, reçoit sans refus) ; le refus d'identité passe avant lui.
- **CA-7** : Un worktree utilise toujours le profil du dépôt principal, même si son chemin correspond à la règle d'un autre profil, et même s'il est ouvert par « Open folder… ». L'ouvrir n'écrit pas l'identité d'un autre profil dans le `.git/config` partagé. Changer de profil depuis un worktree, ou « Reset to rules », vaut pour tout le dépôt.
- **CA-8** : Ouvrir un worktree depuis `History` ne l'ajoute pas aux dépôts récents, revenir dans la fenêtre non plus ; au relancement, le dépôt principal s'ouvre. Un worktree ouvert par « Open folder… » entre dans Recent comme tout dossier (`docs/specs/demarrer-un-depot.md`, CA-4).
- **CA-9** : Un worktree dont le dossier a disparu reste listé, atténué, avec l'infobulle « Folder not found: <chemin> ». Il ne s'ouvre pas : « Open worktree » est désactivé avec cette raison, et un double-clic, ou le checkout de sa branche, l'affiche dans un `Toast` d'erreur. Il n'empêche pas d'afficher le dépôt.
- **CA-10** : Un worktree ajouté ou retiré au terminal apparaît ou disparaît sans rouvrir le dépôt ; un autre worktree qui change de branche aussi. Si c'est le worktree affiché qui est retiré, ou son dossier supprimé à la main (il reste alors listé, CA-9), le worktree principal prend sa place aussitôt (un autre worktree dans un dépôt bare), même pendant une opération en cours, avec un `Toast` d'erreur « Folder not found: <chemin> » ; l'identité n'est pas annoncée comme non conforme, et `ProfileSettings` reste ouvert. Section, étiquettes et menus s'utilisent au clavier : Entrée ouvre le worktree, la touche menu ou Maj+F10 ouvre son menu ; sur une ligne du graphe à plusieurs étiquettes, Tab mène du groupe à celle du worktree.

## Interface
- Textes de l'interface en anglais.
- Écran concerné : `History` (`docs/ux/ecrans/history.md`, « Composants » et « Entrées de `RefContextMenu` » ; maquette `docs/maquettes/history.html`, sections 1, 7 et 14).
- Composants utilisés : `BranchSidebar`, `CommitGraph` / `RefLabel`, `RefContextMenu`, `Toolbar`, `CommitDetail`, `Toast`.
