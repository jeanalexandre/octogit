# Limites connues et risques acceptés

Ce qu'Octogit ne fait pas, ou fait imparfaitement, en connaissance de cause. Une PR qui lève une limite la retire d'ici ; une PR qui en accepte une nouvelle l'ajoute.

## Historique et graphe

- `History` lit au plus 10 000 commits, sans le signaler : au-delà, le graphe s'arrête et les lanes ouvertes descendent jusqu'en bas. Une ref plus ancienne reste dans `BranchSidebar`, sans nœud ni étiquette dans le graphe.
- Une arête d'une autre branche peut croiser le trait pointillé de la ligne WIP.
- À l'ouverture d'un dépôt déjà modifié, le graphe s'affiche d'abord sans la lane réservée au WIP : des branches changent de lane un court instant plus tard. Le délai de 1 s après un changement de l'arbre n'est pas mesuré de bout en bout.
- À 1280 px de large, avec `BranchSidebar` et le panneau de droite ouverts, la colonne des refs descend sous ses 180 px par défaut pour laisser 200 px au message.
- Après le premier stash d'un dépôt ouvert sans stash, la section Stashes de `BranchSidebar` reste à hauteur nulle : son en-tête compte le stash, mais la ligne ne se voit qu'après un redimensionnement ou une réouverture du dépôt.
- `RefContextMenu` peut dépasser de la fenêtre à 1280×720.
- Show diff sur un diff de plus de 5 000 lignes bloque l'écran le temps de créer toutes les lignes : 0,3 à 0,6 s vers 6 000 lignes, 0,8 à 1,8 s à 13 500 (mesuré sous Chromium, dans le conteneur de l'agent). Accepté : un fichier de cette taille gagne plutôt à être découpé.

## Préparer un commit

- Pendant un build dans le dépôt ouvert, l'arbre de travail est relu en continu (toutes les 400 ms environ tant que les écritures ne s'arrêtent pas) : le coût en CPU croît avec la taille du dépôt.
- Modifier hors d'Octogit le contenu d'un fichier déjà listé ne change pas la liste et n'émet rien : un `DiffView` ouvert sur ce fichier n'est pas relu.
- « Amend last commit » demande un fichier indexé. Pour changer seulement le message, passer par `CommitDetail` sur un arbre propre.
- Indexer un bloc ou des lignes d'un fichier qui n'est pas en UTF-8 le relit avec perte.
- Un Discard ne s'annule pas.
- Les renommages sont détectés au seuil de 50 %, sans lire `status.renames`. Avec plusieurs fichiers supprimés de contenu identique, la ligne affichée et l'ancien chemin rétabli par Unstage peuvent différer.
- Un renommage pur s'affiche « +0 −0 » avec « No more changes in this file » dans `DiffView`, et comme une suppression et un ajout dans `ResetHardDialog`.

## Synchroniser

- « Already up to date. » après un Pull repose sur le retard connu avant le lancement : si la distante a avancé depuis le dernier fetch, le message peut être faux.
- Avec plusieurs remotes, un seul injoignable fait passer `FetchStatus` à « offline », même si les autres ont été récupérés.
- Hors réseau, l'échec d'un push de tag reste un texte près du bouton, sans `Toast` ni « Details ».

## Réécrire et résoudre

- `git reset --hard` écrase un fichier non suivi qui porte le chemin d'un fichier suivi du commit cible, sans que `ResetHardDialog` l'annonce.
- Un Pop ou un Apply en conflit n'est connu qu'en mémoire : après une fermeture d'Octogit, `OperationBanner` ne revient pas et les gestes ne sont plus bloqués, alors que les fichiers restent « Conflict » dans `WorkingChanges`. Done désindexe tout l'index, contenu conservé.
- L'alerte « déjà poussé » du rebase interactif lit l'amont local, sans réseau : elle reflète la dernière récupération.
- Un merge ou un rebase arrêté sans fichier en conflit est annulé. Avec `rerere`, un conflit déjà résolu par Git n'est donc pas présenté ; aucun commit n'est perdu.

## Worktrees

- Supprimer un worktree en HEAD détachée n'annonce pas ses commits que ne porte aucune branche : ils ne se retrouvent plus que par leur SHA.
- Un worktree dont le dossier est encore là mais sans son fichier `.git` compte comme disparu, et Git refuse d'en retirer l'entrée : supprimer d'abord le dossier à la main.
- Un worktree supprimé reste dans Recent s'il avait été ouvert par « Open folder… » : Remove from recent l'en retire.

## Messages de Git

- La sortie de Git suit la langue du poste pour commit et amend, Stage et Unstage, Discard, Stash, Pop, Apply, Drop, Reset et l'écriture du profil dans `.git/config` : un refus de ces gestes peut s'afficher en français dans l'interface en anglais. Les messages des autres gestes restent en anglais.
- Le message d'une ligne reprend la première ligne utile de Git : il peut contenir un chemin ou finir par deux-points, la suite étant sous « Details ».

## Profils et identité

- Un dépôt rattaché reçoit `core.sshCommand` avec `-F none` : `~/.ssh/config` est ignoré pour ce dépôt (alias d'hôte, `ProxyCommand`). Importer un réglage local dans un profil le réécrit aussi sous cette forme.
- La passphrase est transmise à `ssh-keygen` par l'environnement du sous-processus : un autre processus du même utilisateur peut la lire pendant l'appel.
- Le test de connexion accepte la clé d'hôte de github.com au premier contact (`accept-new`), sans clé épinglée.
- Une clé générée pendant un changement de profil reste sur le disque et dans le trousseau, sans profil ni message.
- Modifier ou supprimer un profil ne touche que les dépôts de Recent.
- Sous Linux, Octogit se connecte au Secret Service une seule fois, au premier usage du trousseau. S'il est absent à ce moment, « The keychain is unavailable: … » s'affiche jusqu'au relancement d'Octogit, même une fois le service démarré. S'il redémarre pendant qu'Octogit tourne, la connexion gardée ne vaut plus rien : les passphrases ne sont plus ni lues ni enregistrées (« The keychain could not be read: … », « The passphrase could not be saved in the keychain: … ») jusqu'au relancement d'Octogit.
- Remove from recent garde le rattachement manuel du chemin, comme la suppression du profil rattaché.

## Données et mises à jour

- Un échec d'écriture de `preferences.json`, ou dans `repositories.json` de Recent, du profil choisi au clone ou de l'état des dossiers de `BranchSidebar`, est ignoré sans message. Deux clics très rapprochés sur des dossiers peuvent perdre l'un des deux états.
- Une release retirée pendant la session laisse `UpdateBanner` et `ChangelogDialog` inchangés jusqu'au lancement suivant ou jusqu'à une vérification manuelle réussie (« Check for updates » d'`AboutDialog`).

## Mac Intel

- La CI des pull requests ne tourne pas sur Mac Intel, et les e2e n'y tournent jamais : un défaut propre à Intel ne se voit qu'au build de la release, ou à l'usage.
- GitHub annonce la fin de ses machines macOS Intel pour l'automne 2027. Sans elles, l'installateur Intel ne pourra plus être construit : les versions suivantes ne sont pas garanties sur ces Mac.

## Windows

- Le `PATH` du processus est recomposé à chaque contrôle de Git, dossiers du registre d'abord : un autre `git` placé en tête dans un terminal peut passer derrière.
- `core.sshCommand` nomme `ssh` sans chemin absolu : Git for Windows peut lancer son `ssh` embarqué plutôt que l'OpenSSH de Microsoft. La clé du profil reste imposée.

## Dépendances

- `pnpm audit:deps` ignore deux avis de sécurité acceptés : GHSA-gcqx-w48m-w2h4 (`deepmerge`) et GHSA-fc5q-39xc-vjpf (`picomatch`). Raisons et conditions de retrait : `docs/stack.md`, « Audit des dépendances ».
