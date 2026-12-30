# Brief : Octogit

> Produit par `/brainstorm`. Une page maximum. Validé par l'humain le 22/10/2026.
> Révisions : 23/10/2026 — retour de `/ux` : J-2, J-3, J-11, J-12 précisés, J-14 ajouté (réinitialiser sur le remote), Undo en non-objectif.
>   23/10/2026 — retour de `/ux` : J-14 élargi à n'importe quel commit et aux modes soft, mixed, hard.
>   06/11/2026 — retour de `/ux` (direction visuelle) : J-13 bloque au lieu d'alerter, J-15 ajouté (thème, palette, halo), thèmes personnalisés en non-objectif.
>   06/11/2026 — retour de `/spec` (revenir-en-arriere) : J-16 ajouté (gérer les branches), outils de branches avancés en non-objectif.
>   08/11/2026 — retour de `/stack` : J-17 ajouté (installer Git en un clic sur un Mac neuf), gestion des versions et des installations de Git en non-objectif.
>   26/11/2026 — retour de `/ux` (usage multi-comptes) : J-18 ajouté (filtrer les dépôts récents par profil), épinglage de dépôts et regroupement par dossier ou espace de travail en non-objectif. Révision du 26/11/2026 validée par l'humain le 26/11/2026.
>   18/12/2026 — nouvelle idée (build et distribution) : cible élargie à moins de dix collègues proches sur macOS, Windows et Linux ; J-17 étendu aux trois systèmes ; J-19, J-20, J-21 ajoutés (installateurs, notification de mise à jour avec changelog, anciens builds stables) ; non-objectif « Windows et Linux » retiré, « Usage par d'autres que moi » précisé ; dépôt rendu public en consultation seule. Révision du 18/12/2026 validée par l'humain le 18/12/2026.

## Problème
Je veux un client Git de bureau complet que je contrôle entièrement : gratuit, au périmètre figé, sans abonnement ni fonctionnalités superflues imposées. GitKraken couvre mon usage depuis des années, mais ses évolutions ne m'apportent plus rien et son coût augmente. Au quotidien, je jongle entre plusieurs comptes (plusieurs entreprises et un compte perso) et je veux que chaque dépôt utilise toujours la bonne identité et la bonne clé, quel que soit l'outil qui lance Git. (modifié le 18/12/2026) Je veux aussi pouvoir mettre l'outil entre les mains de quelques collègues proches, sur leur système, sans repasser par une installation manuelle ni les laisser sur une version défectueuse.

## Cible
(modifié le 18/12/2026) Moi : développeur qui segmente ses usages entre plusieurs comptes pro et un compte perso, sur macOS. Puis moins de dix collègues proches, sur macOS, Windows ou Linux, qui acceptent d'installer une application non signée. Le code est public. Tout utilisateur d'Octogit peut signaler un bug : les issues sont ouvertes à tous.

## Jobs-to-be-done
- **J-1** : Quand j'ouvre un dépôt, je veux voir l'historique sous forme de graphe en lanes colorées, branches distantes non récupérées comprises, pour comprendre l'état du projet d'un coup d'œil.
- **J-2** (modifié le 23/10/2026) : Quand je prépare un commit, je veux stager, écrire le message et la description, amender, stasher et réappliquer, appliquer ou supprimer un stash choisi depuis l'interface, pour garder un historique propre sans taper de commandes.
- **J-3** (modifié le 23/10/2026) : Quand je synchronise, je veux faire fetch, pull (en avance rapide seulement ou en rebase, au choix comme action par défaut du bouton), push et poser des tags, pour échanger avec le remote en un clic sans fusion surprise.
- **J-4** : Quand je relis le travail, je veux consulter le détail d'un commit et le diff d'un fichier dans ce commit, pour comprendre ce qui a changé. Le diff s'ouvre sur la première modification, et toutes les modifications se repèrent d'un coup d'œil. Le code du diff est coloré selon le langage du fichier.
- **J-5** : Quand je cherche un changement passé, je veux rechercher dans l'historique par message, auteur ou SHA, pour le retrouver vite.
- **J-6** : Quand j'intègre une branche, je veux lancer un merge ou un rebase en sélectionnant une branche puis par clic droit sur la cible, pour éviter les erreurs de sens.
- **J-7** : Quand je nettoie une branche, je veux un rebase interactif (pick, reword, squash, fixup, drop, réordonner), pour réécrire l'historique sans éditer de fichier todo. Réordonner se fait au clavier, aux boutons ou par glisser-déposer.
- **J-8** : Quand je dois reporter ou annuler un commit, je veux faire un cherry-pick ou un revert, pour corriger sans manipulation manuelle.
- **J-9** : Quand un merge ou un rebase produit des conflits, je veux les résoudre et réécrire les fichiers depuis l'interface, pour terminer l'opération sans changer d'outil.
- **J-10** : Quand je récupère un projet, je veux le cloner par URL dans le bon profil, pour commencer à travailler tout de suite.
- **J-11** (modifié le 23/10/2026) : Quand je configure mes comptes, je veux définir des profils (identité Git, clé SSH existante ou générée, clé publique à copier vers GitHub, signature des commits), pour séparer pro et perso.
- **J-12** (modifié le 23/10/2026) : Quand j'ouvre ou clone un dépôt, je veux qu'il soit rattaché automatiquement au bon profil (par chemin local ou propriétaire du remote) et que ce profil soit écrit dans son `.git/config` local ; si un réglage local différent existe, je veux choisir entre l'écraser, le récupérer comme profil ou ne rien changer, pour que le terminal, l'éditeur et les agents utilisent aussi le bon compte.
- **J-13** (modifié le 06/11/2026) : Quand je m'apprête à committer ou pousser avec une identité qui ne correspond pas au profil du dépôt, je veux en être empêché jusqu'à correction (changer de profil, amender ou réinitialiser), sans contournement, pour ne jamais publier avec le mauvais compte.
- **J-14** (ajouté le 23/10/2026, modifié le 23/10/2026) : Quand je veux ramener ma branche à un état antérieur ou à sa version distante, je veux la réinitialiser sur n'importe quel commit en choisissant ce que je garde (soft, mixed, hard) et en voyant ce qui sera perdu, pour repartir proprement sans passer par le terminal.
- **J-15** (ajouté le 06/11/2026) : Quand je passe la journée dans l'outil, je veux choisir le thème (sombre, clair, système), la palette (Neon, Kraken), séparément pour le thème sombre et pour le thème clair, et le halo (activé ou non), et créer mes propres palettes, d'interface et de syntaxe, au contraste garanti, et les exporter ou en importer une par un fichier JSON, pour travailler dans un environnement qui me plaît.
- **J-16** (ajouté le 06/11/2026) : Quand je change de tâche, je veux changer de branche (locale, ou distante jamais récupérée), créer une branche depuis la courante ou un commit, renommer ou supprimer une branche locale, et supprimer une branche sur `origin`, pour naviguer entre mes travaux sans terminal.
- **J-17** (ajouté le 08/11/2026, modifié le 18/12/2026) : Quand je lance Octogit sur une machine neuve ou réinstallée (macOS, Windows ou Linux) où Git n'est pas encore installé, je veux être guidé en un clic vers l'installation de Git adaptée au système, puis qu'Octogit reprenne seul une fois Git disponible, pour démarrer sans passer par le terminal.
- **J-18** (ajouté le 26/11/2026) : Quand je passe d'un compte à l'autre, je veux filtrer mes dépôts récents par profil et ouvrir directement le dernier dépôt de ce profil (sinon le premier de la liste), pour changer de contexte sans chercher dans une liste mêlée.
- **J-19** (ajouté le 18/12/2026) : Quand je veux installer Octogit sur une autre machine ou le donner à un collègue, je veux télécharger depuis la release GitHub un installateur pour macOS, Windows ou Linux, avec les mêmes fonctionnalités partout, pour l'utiliser sans compiler.
- **J-20** (ajouté le 18/12/2026) : Quand une nouvelle version est publiée, je veux qu'Octogit m'informe qu'elle est disponible et m'affiche son changelog (le même que sur la page de la release), sans l'installer à ma place, pour décider de la télécharger. Je peux aussi vérifier moi-même, depuis « About Octogit », si une nouvelle version existe.
- **J-21** (ajouté le 18/12/2026) : Quand une version récente pose problème, je veux retrouver les deux ou trois derniers builds stables sur GitHub et réinstaller l'un d'eux, pour continuer à travailler pendant que le défaut est corrigé.
- **J-22** : Quand je rencontre un bug dans Octogit, je veux le décrire dans l'application et le retrouver dans une issue GitHub pré-remplie avec la version installée, pour qu'il soit qualifié puis corrigé.
- **J-23** : Quand un dépôt a plusieurs worktrees, je veux les voir dans le graphe et le panneau latéral, passer de l'un à l'autre et les supprimer proprement, pour suivre plusieurs travaux en parallèle sans terminal.
- **J-24** : Quand je lis l'historique d'un projet qui utilise gitmoji, je veux voir les codes comme `:bug:` en emoji, pour reconnaître la nature d'un commit d'un coup d'œil.

## Non-objectifs
- Contributions de code par des tiers.
- ~~Windows et Linux : macOS seulement.~~ (retiré le 18/12/2026)
- Intégration OAuth GitHub, liste des dépôts du compte, avatars GitHub, pull requests et issues des dépôts ouverts dans Octogit. Le signalement d'un bug d'Octogit (J-22) n'en relève pas.
- GitLab, Bitbucket et autres fournisseurs.
- Génération du message de commit par IA, terminal intégré.
- Onglets ou espaces de travail multi-dépôts.
- Historique d'un fichier et blame.
- Sous-modules, Git LFS.
- Création, déplacement et verrouillage d'un worktree.
- Glisser-déposer d'une branche sur une autre pour un merge ou un rebase.
- Annulation (Undo) des opérations : une erreur se rattrape au terminal.
- Toute modification de la configuration Git globale (`~/.gitconfig`).
- Réglage de police et de taille.
- (modifié le 18/12/2026) Mise à jour de Git ou version minimale exigée, choix entre plusieurs Git installés, installation par Homebrew ou Git embarqué, vérification d'autres outils que Git.
- Suppression en lot des branches fusionnées, renommage d'une branche sur `origin`, comparaison de deux branches, stash automatique au checkout, épinglage ou masquage de branches.
- Favoris ou épinglage de dépôts, regroupement des dépôts par dossier ou par espace de travail.
- (ajouté le 18/12/2026) Installation automatique des mises à jour, canal bêta, retour à la version précédente depuis l'application, réglage de la fréquence de vérification ou « ne plus me prévenir ».
- (ajouté le 18/12/2026) Signature et notarisation des installateurs, publication dans Homebrew, winget, apt ou Flathub.
- Sélecteur de gitmoji à la saisie d'un message de commit.

## Hypothèses risquées
| Hypothèse | Comment la vérifier |
|---|---|
| Écrire l'identité et la clé SSH dans le `.git/config` local suffit à isoler deux comptes sur le même hôte `github.com` | Pousser depuis deux dépôts rattachés à deux comptes GitHub différents, depuis Octogit et depuis le terminal |
| Un premier jalon (graphe, commit, push, profils) sert au quotidien avant le rebase interactif et les conflits | L'utiliser pour de vrai pendant deux semaines avant d'attaquer ces briques ; noter chaque retour forcé à GitKraken |
| Le rebase interactif et la résolution de conflits pilotés par l'interface ne laissent jamais un dépôt dans un état cassé | Interrompre, annuler et reprendre ces opérations sur un dépôt jetable, comparer avec `git status` |
| Le rattachement automatique peut détecter un réglage local fait à la main et le signaler au lieu de l’écraser | Ouvrir un dépôt qui a déjà un `user.email` local différent et vérifier qu'Octogit le signale |
| Le graphe reste fluide sur mes dépôts réels (le plus gros ~2 000 commits) | Ouvrir un dépôt de 10 000 commits (5× de marge) et vérifier le défilement |
| (ajouté le 18/12/2026) Les profils, clés SSH et le blocage d'identité (J-11 à J-13) se comportent comme sur macOS sous Windows et Linux | Rejouer la vérification d'isolation de deux comptes sur une machine de chaque système |
| (ajouté le 18/12/2026) Le dépôt peut devenir public sans exposer de secret, ni dans l'état actuel ni dans l'historique | Parcourir l'état et l'historique avant publication ; tout secret trouvé est renouvelé et désactivé |

## Critère de succès
GitKraken est désinstallé, et tout le travail Git quotidien, sur tous les comptes pro et perso, se fait dans Octogit ou dans le terminal, sans un seul commit ni push avec le mauvais compte pendant un mois.
(ajouté le 18/12/2026) Trois personnes, une par système (macOS, Windows, Linux), installent Octogit depuis la release GitHub sans aide. Je publie une nouvelle version : chacune est prévenue dans l'application avec le changelog. Sur un build défectueux, un ancien installateur stable reste disponible et réinstallable.
