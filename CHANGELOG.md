# Changelog

Chaque PR ajoute ses changements visibles par l'utilisateur sous « Unreleased ». `pnpm release:prepare` renomme cette section en `## X.Y.Z` et ouvre la PR qui publie la version.

## Unreleased

- Dans le graphe, le nœud d'un commit (cercle aux initiales) et celui d'un stash (carré à icône d'archive) sont remplis de la couleur pleine de leur branche, au lieu d'une version pâle. Les initiales, en gras, et l'icône sont blanches en thème clair et foncées en thème sombre, comme le texte des étiquettes de branche.
- Le diff d'un fichier s'ouvre à la place du graphe : la barre d'outils, les branches et le panneau de droite restent visibles et utilisables. Le fichier ouvert est marqué dans sa liste, un clic sur un autre fichier l'affiche aussitôt. Échap ramène au même endroit du graphe ; sélectionner une autre ligne (recherche, branche du panneau de gauche) ferme le diff et la montre. Le diff d'un commit s'ouvre en unifié, et le choix entre unifié et côte à côte est mémorisé pour tous les dépôts.
- Les worktrees d'un dépôt se voient dans `History` : une section « Worktrees » du panneau latéral les liste avec leur branche, une icône d'arbre marque dans le graphe les branches occupées par un autre worktree, et un worktree en HEAD détachée a son étiquette. Un double-clic ou « Open worktree » passe de l'un à l'autre dans la même fenêtre. Faire le checkout d'une branche occupée ouvre son worktree, et elle ne peut plus être supprimée ni déplacée sous lui. Un worktree garde le profil du dépôt principal et n'entre pas dans les dépôts récents.
- Le checkout d'une `origin/…` dont la branche locale de même nom est sur un autre commit (en retard, en avance ou divergente) remet directement la locale sur la distante, la fait suivre et la rend courante, sans dialogue : la confirmation « … already exists locally. Reset it to origin/…? » et ses choix « Checkout local as is » et « Reset and checkout » disparaissent. Les commits de la locale absents de la distante ne se retrouvent ensuite que par le reflog. Des modifications non commitées que ce checkout écraserait le refusent, comme avant, même sur la branche courante.
- Un profil qui signe ses commits fonctionne même quand `~/.gitconfig` contient un `gpg.ssh.program` vide : le commit est créé et signé avec la clé du profil, au lieu d'échouer sur « cannot run : ». Un `gpg.ssh.program` global non vide (programme d'un gestionnaire de mots de passe) reste utilisé, et `~/.gitconfig` n'est pas modifié.
- Un profil qui signe ses commits signe avec sa clé SSH même quand elle n'est pas chargée dans `ssh-agent` (clé sans passphrase) : le commit et « Fix commit identity » n'échouent plus sur « Couldn't get agent socket? ». Un dépôt déjà configuré par une version précédente est mis à jour sans dialogue à l'ouverture.
- Signaler un bug depuis Octogit : l'icône d'insecte « Report a bug », à droite de la barre d'outils, ou « Report a Bug… » dans le menu de l'application (menu Octogit sous macOS, Help sous Windows et Linux) ouvre un dialogue où décrire le bug (titre, étapes, constaté, attendu). « Continue on GitHub » ouvre dans le navigateur une issue pré-remplie avec ces textes, la version d'Octogit et le système, à relire et envoyer soi-même avec un compte GitHub. Rien d'autre n'est transmis, et les textes ne sont jamais écrits sur le disque.
- La ligne WIP du graphe compte les fichiers par statut au lieu du seul total « 3 changed files » : crayon (modifiés), + (ajoutés, non suivis compris), − (supprimés), → (renommés), ⚠ (conflits), avec les icônes et couleurs de `WorkingChanges`. Seuls les compteurs non nuls s'affichent ; chacun a son infobulle (« 3 modified », « 2 conflicts »).
- Changer de branche dans un gros dépôt dont l'arbre de travail est propre n'affiche plus de ligne WIP passagère avec les fichiers de la branche quittée : pendant le checkout, Octogit ne publie plus l'état de l'arbre, et seules les vraies modifications non commitées apparaissent ensuite.
- Avec le Halo en thème sombre, les branches du graphe restent nettes : les lanes et le trait pointillé du WIP ne portent plus de lueur, comme sous macOS (sous Windows, elles paraissaient floues). Les nœuds, le fil des refs, les étiquettes, les boutons, le focus et le cadre de la ligne sélectionnée gardent leur lueur.
- Sous Windows, plus aucune console ne clignote quand Octogit lance `git` ou `ssh`, et la fenêtre reste utilisable pendant les lectures du dépôt : retour dans la fenêtre et clic sur un commit ne la figent plus. Un retour dans la fenêtre lance beaucoup moins de processus `git` (8 au plus au lieu d’une trentaine).
- Sous Windows, une règle Path rattache bien le dépôt à son profil, comme sous macOS et Linux : `~/Dev/Pro/**` correspond à `C:\Users\<nom>\Dev\Pro\app`, et un motif s’écrit avec `/` ou `\` (`C:\Work\**`, `~\Dev\**`) ; le chemin de la clé SSH accepte aussi `~\`.
- La fenêtre « Local Git config differs from profile… » ne se referme plus toute seule après un choix de profil ou « Reset to rules », et le menu du badge de profil rouvert aussitôt reste ouvert.
- Un Pop ou un Apply que Git refuse après avoir restauré une partie du stash (un fichier non suivi du même nom gêne, par exemple) affiche les fichiers restaurés dans `WorkingChanges` : ils n'apparaissaient qu'au changement suivant.
- Pendant un commit ou un amend qui dure (hook long, signature qui attend une saisie), un fichier modifié dans un éditeur apparaît dans `WorkingChanges` et sur la ligne WIP à la fin du commit, et non plus pendant : les états passagers des hooks et le commit lui-même ne sont plus pris pour des changements extérieurs.

## 0.2.0

- Le nœud d'un commit (cercle aux initiales ou point d'un merge) affiche, au survol ou au focus clavier, la même infobulle « Nom <adresse> » que la colonne Auteur, au-dessus du nœud sans recouvrir le message. La ligne WIP et les stashes n'en ont pas.

- Le texte de l'interface n'est plus surligné quand on redimensionne les colonnes, glisse d'une ligne à l'autre, double-clique ou tape Cmd+A ; le double clic garde son action (checkout). Les champs de saisie, le message d'un commit dans `CommitDetail`, le texte des diffs, Ours et Theirs restent sélectionnables et copiables.

- Les étiquettes de branche distante seule (`origin/…` sans branche locale sur le commit) sont plus discrètes : contour plein de la couleur de la lane à 50 %, sans remplissage ni pointillés, nom en gris atténué, sans lueur Halo. Le rappel de branche au survol passe à un contour à 25 %, sans lueur.

- Dans le graphe, les étiquettes de branche distante seule de `origin` s'affichent sans le préfixe « origin/ » (« feature/graph »), avec l'icône de nuage avant le nom ; celles d'un autre remote gardent leur préfixe. Le rappel de branche au survol perd aussi « origin/ » et reprend les icônes de l'étiquette de la branche.

## 0.1.0

- Release : un tag `vX.Y.Z` construit et publie un installateur pour macOS (puces Apple, `.dmg`), Windows x64 (`.exe`) et Ubuntu x64 (`.deb`), avec les étapes de premier lancement de chaque système.
- La version d'Octogit vient du tag ; un build local sans tag porte la version `0.0.0`.
- Icône d'application `.ico` embarquée pour l'installateur Windows.
- Octogit signale une nouvelle version stable dans un bandeau (« Octogit 1.3.0 is available. », `Open release page`, fermeture ×), au lancement puis toutes les 24 h, sans rien télécharger ni installer ; en cas d'échec de vérification, rien ne s'affiche.
- Une version qui rencontre des données écrites par une version plus récente affiche « Data written by a newer version. » (avec `Open release page` et Quit) et ne s'ouvre pas, sans toucher aux fichiers ; avant une migration, le fichier est copié en `<nom>.v<n>.bak` (4 copies gardées par fichier).
- « What's new » dans le bandeau de mise à jour ouvre les changelogs (rendus en Markdown) des versions stables publiées depuis l'installée, de la plus récente à la plus ancienne ; un lien du changelog s'ouvre dans le navigateur du système.
