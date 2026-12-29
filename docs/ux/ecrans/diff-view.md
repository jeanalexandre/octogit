# DiffView

> Détail extrait de `docs/ux.md` (section « Écrans ») le 06/11/2026. Couleurs : `docs/ux/tokens.md`.

- **Place** : dans `History`, à la place du graphe seulement ; `Toolbar`, `BranchSidebar` et le panneau de droite gardent leur place et leur taille et restent utilisables à la souris et au clavier. Une ligne de code trop longue défile horizontalement dans cette zone
- **En-tête** : deux lignes. Ligne 1 : « Back to graph », SHA et titre du commit (ou « Working changes », « Staged changes »), « File i / n », unifié ou côte à côte (mode commit). Ligne 2 : icône de statut, chemin, lignes ajoutées et supprimées, boutons Stage ou Unstage. Tout tient dans une fenêtre de 1 280 × 720, panneaux ouverts ; le titre et le chemin sont tronqués si besoin, entiers au survol et au focus
- **Fichier ouvert** : marqué dans la liste du panneau de droite (fond et trait à gauche) ; un clic sur un autre fichier l'affiche sans repasser par le graphe, y compris entre « Unstaged » et « Staged » ; Previous file et Next file déplacent la marque
- **Fermeture** : Échap ou « Back to graph » rend le graphe, même sélection et même défilement ; Échap ferme d'abord un menu, un dialogue ou l'infobulle d'un texte tronqué, ou quitte le champ en cours de saisie, sans fermer le diff. Le diff se ferme aussi quand une autre ligne du graphe est sélectionnée (branche de `BranchSidebar`, résultat de recherche), quand une saisie s'ouvre dans le graphe (nom d'une branche ou d'un tag), quand le dépôt ou le worktree change, quand le fichier quitte sa liste par un geste fait hors de `DiffView` (Commit, Stage all, Unstage all, Discard, terminal) et quand le commit affiché est remplacé (Amend). Un fetch automatique ne le ferme pas ; le dernier bloc indexé depuis `DiffView` non plus (« No more changes in this file »)
- **Clavier** : tant que le diff est ouvert, ↑ et ↓ ne changent pas la sélection du graphe
- **Affichage** : unifié par défaut en mode commit ; le choix entre unifié et côte à côte est mémorisé pour tous les dépôts ; modes travail et indexé toujours en unifié
- **Contenu et actions** : Diff de travail (Stage file, Stage hunk par bloc, Stage selected lines), indexé (Unstage file, Unstage hunk, Unstage selected lines) ou de commit ; unifié ou côte à côte (commit seulement) ; « File i / n », fichier précédent / suivant ; Échap
- **Mots modifiés** : quand une ligne ajoutée remplace une ligne supprimée (même rang dans le bloc, comme côte à côte), les mots retirés sont surlignés dans la ligne rouge et les mots ajoutés dans la ligne verte, d'un fond plus soutenu de la même couleur (`docs/ux/tokens.md`, « Dérivés ») ; le reste de la ligne garde son fond, les signes + et − restent affichés. Un mot ou un identifiant est surligné en entier, une ponctuation ou une espace seule, indentation comprise. Même surlignage en travail, indexé et commit, en unifié et côte à côte
- **Sans surlignage** : ligne seulement ajoutée ou seulement supprimée · ligne presque entièrement réécrite · ligne de plus de 1 000 caractères, d'un côté ou de l'autre · ligne de plus de deux parties modifiées, dans un diff qui en compte plus de 10 000 au total · diff trop gros, tant qu'il est replié
- **États** : binaire (« Binary file », tailles avant et après, Stage file disponible) · trop gros (plus de 5 000 lignes : replié, Show diff, Stage file disponible) · ajout / suppression (un seul côté)
- **Maquette** : `docs/maquettes/diff-view.html`

## Composants
| Composant | Rôle | Écrans | Variantes et états |
|---|---|---|---|
| `DiffView` | Diff unifié ou côte à côte, à la place du graphe | DiffView | travail · indexé · commit · binaire · trop gros |
