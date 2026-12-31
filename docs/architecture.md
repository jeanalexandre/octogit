# Architecture

Comment Octogit est construit aujourd'hui, pour qui va modifier le code. Le détail des choix de bibliothèques est dans `docs/stack.md`.

## Modules

| Module            | Responsabilité                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `crates/git`      | Lecture des dépôts avec `gix`, et opérations par le binaire `git`. Ne dépend pas de Tauri.                                      |
| `crates/identity` | Profils, règles de rattachement, conformité du `.git/config` local, SSH. Ne dépend pas de Tauri.                                |
| `crates/platform` | Intégrations propres à chaque système (dossiers, trousseau, plugins Tauri, contrôle de Git).                                    |
| `crates/store`    | Persistance locale : fichiers JSON versionnés dans le dossier de données.                                                       |
| `crates/update`   | Vérification des versions publiées.                                                                                             |
| `src-tauri/`      | Commandes et événements Tauri (`commands.rs`, sans logique), et l'assemblage des crates par parcours (`attach.rs`…).            |
| `src/`            | Interface Svelte : `App.svelte` orchestre les commandes, écrans dans `src/lib/screens/`, composants dans `src/lib/components/`. |

## Décisions qui engagent la suite

### Lancer un processus

Tout processus lancé hors des tests (`git`, `ssh`, `ssh-keygen`, `reg`…) passe par `process::command` du crate qui le lance (`crates/git`, `crates/identity`, `crates/platform`), jamais par `Command::new`. Sous Windows, ce helper pose `CREATE_NO_WINDOW` : l'application est compilée sans console (`windows_subsystem = "windows"`) et Windows en ouvrirait une par processus. `src-tauri/tests/no_console.rs` lit les sources et échoue sur un `Command::new(` écrit ailleurs, hors du module de tests de fin de fichier. Un nouveau crate qui lance des processus ajoute son propre `process.rs`.

### Commandes Tauri hors du fil principal

Une commande Tauri `pub fn` synchrone s'exécute sur le fil principal : la fenêtre ne répond plus tant qu'elle n'a pas fini. Les commandes de lecture appelées au retour dans la fenêtre et au clic sur un commit (`open_repository`, `open_worktree`, `read_repository`, `get_identity_mismatch`, `get_commit_detail`, `get_commit_email`, `commit_file_diff`, `working_file_diff`, `get_working_tree`, `get_graph`, et celles déjà asynchrones) sont `pub async fn` et confient leur travail à `spawn_blocking` (`off_main_thread` dans `commands.rs`). `src-tauri/tests/main_thread.rs` le vérifie pour les dix premières. Le pont de test (`examples/octogit-bridge.rs`) attend leur résultat par `block_on`.

Conséquences :

- `open_repository` et `open_worktree` écrivent (dépôts récents, identité à la première ouverture) : un verrou (`OPENING`) fait passer deux ouvertures l'une après l'autre.
- Les réponses peuvent arriver dans le désordre. Côté interface, chaque lecture garde un numéro de demande ou vérifie que le dépôt et la sélection n'ont pas changé avant d'écrire l'état : `openSeq` (ouverture d'un dépôt), `repositorySeq` (relecture au retour), `identitySeq`, `pushCheckSeq`, `rewriteSeq`, `graphAsked`, `selected === id` (détail d'un commit).

### Worktrees

Un worktree lié partage avec le principal `.git/config`, les refs, les stashes et les objets ; son index, sa HEAD et l'état d'une opération sont à lui, dans `.git/worktrees/<nom>/`. Aucun code ne suppose donc que `<dépôt>/.git` est un dossier : passer par `git_dirs` (`crates/git/src/worktree.rs`) ou par `git rev-parse`.

- **Lecture** : `read_worktrees` lit les fichiers de `.git/worktrees/` sans ouvrir chaque worktree : une entrée illisible ou un dossier disparu ne doit jamais empêcher d'afficher le dépôt. `RepositoryView.worktrees` en est la seule source pour l'interface ; `src/lib/worktrees.ts` en déduit quel worktree occupe une branche (`occupantOf`).
- **Branche occupée** : l'interface ouvre le worktree au lieu de faire le checkout, et le cœur refuse de son côté (`CheckoutError::InWorktree`, `BranchError::InWorktree`). Ce refus n'est pas redondant : `git switch -C`, utilisé pour une `origin/…`, déplace sans rien dire une branche courante ailleurs avec d'anciennes versions de Git. Un nouveau geste qui déplace ou supprime une branche locale non courante appelle `worktree_using` d'abord.
- **Profil** : ce qui rattache un dépôt à un profil (règles, choix manuel) passe par `worktree::owner` (`src-tauri/src/worktree.rs`), qui rend le dépôt principal, jamais par le chemin ouvert. Les états d'affichage par dépôt (dossiers repliés, largeur du graphe) restent propres au chemin ouvert.
- **Recent** : `open_worktree` met le dépôt principal en tête de Recent, jamais le worktree ; `open_repository` (« Open folder… », `RepoPicker`) y met le dossier ouvert. Comme `open_repository` écrit Recent, le retour dans la fenêtre sur un worktree lié passe par `read_repository`, qui n'écrit rien.
- **Surveillance** : `WorkingTreeWatcher` surveille aussi les dossiers de Git hors du worktree ouvert, et émet `repository-changed` quand la liste des worktrees change, ou quand le worktree ouvert lui-même a disparu (et quand une ref change, voir « Surveiller les refs ») ; l'interface relit alors le dépôt, et si le worktree ouvert n'est plus là, `leaveMissingWorktree` (`src/App.svelte`) ouvre le principal. Une lecture ou un fetch automatique peut échouer avant cet événement : toute lecture dont l'échec s'annonce par un `Toast` appelle d'abord `goneAfterReread`, qui relit le worktree, pour que seule la disparition soit annoncée (« Delete local » passe par `branchGoneAfterReread`, qui voit aussi la branche déjà supprimée hors d'Octogit). Un dossier disparu n'a pas de `.git/config` lisible : ce n'est pas un écart d'identité (`current_mismatch` rend `None`), mais `ensure_conform` y refuse toujours les commits.
- **Suppression** : `delete_worktree` (`crates/git/src/worktree.rs`) passe par `git worktree remove --force`, jamais par `git worktree prune`, qui retirerait aussi les entrées des autres worktrees disparus (disque débranché…). `--force` saute les contrôles de Git : `deletable` refait les refus (principal, ouvert, verrouillé, opération en cours, dossier qui contient un autre worktree) avant la confirmation et avant la suppression. Un échec de `git worktree remove` ne prouve pas que le worktree existe encore : quand l'effacement du dossier échoue, Git retire quand même l'entrée. `delete_worktree` relit donc la liste avant de choisir l'erreur (`FolderLeft` ou `Failed`). La branche part après le worktree, par `delete_branch` : tant qu'il existe, il l'occupe.
- **Choix mémorisé par le profil** : `Profile.delete_worktree_branch` n'est pas dans `ProfileView`. `profiles::save` le reprend du profil enregistré ; tout nouveau champ sans saisie dans `ProfileSettings` fait de même, sinon un Save l'efface.

### Lire le `.git/config` local

`LocalConfig::read` (`crates/identity/src/local.rs`) lit tout le `.git/config` local en un seul `git config --local --null --list`, avec les règles de `git config --get` : dernière valeur d'une clé à plusieurs valeurs, section et nom sans casse, sous-section avec. `read_local` et `read_origin_url` passent par lui. Dans `attach.rs`, `resolve_and_read` lit une seule fois le fichier pour la règle (URL d'`origin`) et la conformité. Un retour dans la fenêtre lance au plus 8 processus `git` sur un dépôt conforme : `src-tauri/tests/git_process_count.rs` les compte.

### Programme de signature SSH

Un profil qui signe écrit `commit.gpgsign`, `gpg.format` et `user.signingkey` dans le `.git/config` local, mais `git` prend `gpg.ssh.program` dans toutes les portées. Une valeur effective vide (`program =` dans `~/.gitconfig`) fait échouer tout commit signé (« cannot run : »). `ensure_ssh_program` (`crates/identity/src/local.rs`) lit alors la valeur effective par `git config --get gpg.ssh.program` (seule lecture de `~/.gitconfig`) et, si elle est vide, écrit `gpg.ssh.program = ssh-keygen` en local ; une valeur non vide (programme d'un gestionnaire de mots de passe) ou absente reste celle de `git`. Il tourne après l'écriture du profil (`apply_profile_over`, `overwrite_profile`, donc la propagation) et sur un dépôt déjà conforme, ce qui complète sans dialogue les dépôts écrits avant lui ; un processus `git` de plus par rattachement, pour un profil qui signe seulement. `gpg.ssh.program` reste hors de `KEYS` et `GROUPS` : l'y ajouter rendrait non conformes les dépôts déjà écrits et ceux qui gardent le programme global.

### Signature SSH

`expected_values` (`crates/identity/src/local.rs`) écrit dans `user.signingkey` le chemin absolu du `.pub` de la clé du profil, jamais le texte de la clé publique : avec un texte, Git signe par `ssh-keygen -U` et exige que la clé soit dans `ssh-agent` ; avec un chemin, `ssh-keygen` essaie l'agent puis lit la clé privée à côté du `.pub`. L'ancienne valeur (le texte de la clé publique du même profil) compte comme conforme : `with_current_signing_key` la remplace pour les comparaisons (badge de Recent, propagation), `replace_former_signing_key` l'écrit (`resolve_and_read` de `attach.rs`, `apply_profile`). `src-tauri/tests/signing_key.rs` signe avec une vraie clé, sans agent.

### Signaler un bug

`src/lib/bugReport.ts` construit l'adresse de la page de nouvelle issue pré-remplie (paramètres `template`, `title`, puis l'`id` de chaque champ du formulaire `.github/ISSUE_TEMPLATE/signaler-un-bug.yml`) et juge sa longueur à chaque frappe ; `check_bug_report_address` (`crates/platform`) refuse, avant l'ouverture et la copie, toute adresse qui n'est pas exactement cette page avec ces paramètres. Ajouter un champ au signalement demande donc de le changer aux trois endroits : formulaire, `bugReport.ts`, `BUG_REPORT_PARAMS` ; `src/lib/bugReport.test.ts` vérifie que les champs remplis existent dans le formulaire. Les textes saisis vivent seulement dans l'état d'`App.svelte` (jamais passés à une commande hors de l'adresse).

### Surveiller l'arbre de travail pendant une écriture d'Octogit

`WorkingTreeWatcher` (`crates/git/src/working_tree.rs`) relit l'arbre après 100 ms de calme ou 400 ms de rafale, et ne publie que s'il diffère du dernier état montré (`remember`). Une écriture d'Octogit lui laisse deux occasions de publier à tort : un état passager (`git switch` réécrit l'arbre avant l'index : un faux WIP), et l'état final, s'il le lit avant que l'écriture ne l'ait relu et retenu. Une écriture se fait donc sous un `OctogitWrite` (aujourd'hui : `checkout`, commit et amend, Stage, Unstage et Discard de `stage.rs` et `working_tree.rs`, Stash, Pop et Apply de `stash.rs`) : tant qu'il vit, le watcher ne lit ni ne publie rien, et jette une lecture qu'il a chevauchée (compteur et génération par dépôt) ; à sa fin, même en échec, le watcher reprend et publie l'arbre s'il diffère du dernier état montré. Deux règles : une écriture qui rend l'arbre relu appelle `remember` avant la fin de son `OctogitWrite` ; une écriture qui rend une erreur, ou un checkout, n'appelle pas `remember` : l'interface n'a pas reçu l'arbre laissé (refus, hook, délai dépassé), seul le watcher le lui donne. Un commit garde son `OctogitWrite` pendant ses hooks et sa signature : un changement extérieur fait entre-temps est rapporté à la fin du commit (preparer-un-commit CA-51). Merge, rebase, pull, reset, cherry-pick, revert, le Continue et l'Abort de l'une de ces opérations, et la création d'une branche avec checkout écrivent encore sans `OctogitWrite` (le Done et l'Abort d'un Pop ou d'un Apply en conflit en ont un). `crates/git/tests/checkout_watch.rs` et `fixtures/slow-checkout.sh` (filtre `smudge` qui ralentit chaque fichier) le vérifient pour le checkout, `crates/git/tests/own_writes_watch.rs` (filtre `clean` qui retient la relecture) pour les autres écritures, sans dépendre de la vitesse de la machine.

### Surveiller les refs

Après chaque rafale, `WorkingTreeWatcher` compare aussi les refs (branches, `origin/…`, tags, stashes, branche courante) à celles montrées à l'interface, et émet `repository-changed` si elles diffèrent ; l'interface relit alors le dépôt (`refreshRepository`). `crates/git/src/shown_refs.rs` retient les refs montrées. Quatre règles :

- Une lecture du dépôt pour l'interface passe par `repository_view` (`src-tauri/src/launch.rs`), qui lit les refs par `read_refs_shown`, avant les commits : dans l'ordre inverse, une ref déplacée entre les deux lectures serait retenue sans que ses commits soient affichés.
- L'interface affiche toute relecture qu'elle demande, même après un échec (`showRereadAfterFailure`, `src/App.svelte`) : jetée, elle serait quand même retenue comme montrée, et le changement ne serait plus rapporté.
- Un geste d'Octogit qui écrit des refs prend un `RefsWrite` dès son début et le garde jusqu'à la relecture qu'il rend : ses états passagers (HEAD détachée d'un rebase, branches retirées par `--prune` avant la fin du fetch) et son résultat ne sont pas rapportés. En échec, le watcher rapporte ce que le geste a laissé.
- Un geste réseau qui n'écrit que des branches distantes (fetch, push) prend `RefsWrite::remote` : tant qu'aucune branche distante n'a bougé, un changement fait au terminal est rapporté quand même. Avec `start`, un réseau qui ne répond pas masquerait tout changement à chaque fetch automatique.

`RefsWrite` ne retient que les refs, `OctogitWrite` que l'arbre de travail. Un worktree lié a ses refs dans le `.git` commun : `outside_dirs` (`crates/git/src/worktree.rs`) y surveille `refs/` ; `packed-refs` est à la racine, déjà surveillée. Le pont des tests e2e lance un processus par commande : `RefsWrite` et les refs retenues n'y traversent pas les processus, un geste d'Octogit y provoque une relecture de plus, sans effet visible. `crates/git/tests/refs_watch.rs` et `src-tauri/tests/refs_watch.rs` vérifient ces règles.

### Diff ouvert dans `History`

`DiffView` n'est pas un écran plein : `History` le rend (snippet `diffView`) dans la zone du graphe, et `CommitGraph` reste monté dessous, `inert` et en `visibility: hidden`. Pas `display: none` : il perdrait son défilement et les largeurs qu'il mesure. `ConflictResolver`, `InteractiveRebase` et `PaletteSettings` restent des écrans pleins (`.full-layer`), qui ferment le diff ; `History` reste monté dessous, `inert`, ses raccourcis coupés (`covered`).

L'état du diff (`diff`) vit dans `App.svelte`. Un nouveau geste n'a pas à fermer le diff lui-même, deux règles s'en chargent :

- **La ligne d'où il vient est sélectionnée.** `diffShown` de `History` exige que le commit du diff, ou la ligne WIP, soit la sélection, et qu'aucune saisie ne soit ouverte dans le graphe (`inline`). Tout geste qui passe par `select` ou `selectWip` ferme donc le diff.
- **Son fichier et son commit existent encore.** `followTree` recale le diff sur la liste de son groupe à chaque nouvel arbre, et le ferme si le fichier l'a quittée, sauf par un geste de `DiffView` : le fichier suivant de la liste s'affiche alors (`byDiff`). La surveillance peut publier l'arbre avant la réponse de ce geste : tant qu'il est en cours (`moving`), le diff attend la réponse au lieu de se fermer. Un commit absent du graphe relu ferme son diff, sauf après un fetch automatique (`fetchedCommits`) qui n'a pas aussi relu une réécriture locale (`rewrittenLocally`).

`DiffView` indexe par rang de ligne : il relit le diff à chaque nouvel arbre (`revision`) et oublie les lignes choisies si le contenu a changé, sinon les rangs viseraient d'autres lignes.

Se repérer dans le diff : `src/lib/diffMap.ts` calcule la place de chaque ligne et de chaque bloc sans rien mesurer dans la page, ce qui tient sur des dizaines de milliers de lignes. Règles à garder :

- Toutes les lignes ont la hauteur `LINE` et toutes les barres la hauteur `BAR`, que `DiffView` donne à son CSS. Une ligne qui passerait à la ligne, ou un élément ajouté entre deux lignes, doit entrer dans `diffMap` : sinon l'alignement, « Hunk i / n » et la bande se décalent.
- Tout défilement décidé par le code passe par `place`. Un événement `scroll` à une autre position est un geste de la personne : le compteur suit alors la zone affichée (`aimed` à `null`).
- L'alignement à l'ouverture se fait quand la zone apparaît (`openScroller`), avant que le navigateur ne la peigne.
- La bande (`DiffOverview`) compte en rangs de lignes, pas en pixels du contenu : les barres « Hunk » n'y laissent pas de trou. `ConflictPane` s'en sert aussi : elle ne connaît que des rangs et des marques, le défilement reste à l'appelant.

### Blocs de conflit suivis dans Result

`ConflictPane` garde Result et ses blocs dans un `Draft` (`src/lib/conflictBlocks.ts`) : pour chaque bloc d'origine, sa place dans le texte, ses lignes Ours et Theirs, et le texte posé par le dernier Take. Un bloc résolu n'a plus de marqueurs : seule cette place permet d'y revenir et de changer son choix. Règles à garder :

- Tout changement de Result passe par `takeBlock`, `takeAll` ou `editDraft`, qui décalent les blocs. Un texte posé autrement ferait agir Take au mauvais endroit.
- `editDraft` reçoit le texte d'avant et le curseur d'après la saisie : sans le curseur, supprimer l'une de deux lignes identiques ne dit pas laquelle est au bloc. Une exception : supprimer la ligne vide qui suit un bloc donne le même texte et le même curseur que supprimer le retour à la ligne final du bloc ; le bloc garde alors le sien, et reste ouvert à Take.
- Un bloc sans marqueur à sa place n'est retrouvé ailleurs (coupé puis collé) que dans le texte que l'édition vient d'ajouter. Le chercher dans tout Result lui donnerait les marqueurs d'un bloc identique resté à sa place.
- « Retouché à la main » se déduit en comparant le texte du bloc à celui que Git ou le dernier Take y a mis, sans indicateur à tenir.
- Le `Draft` garde les blocs de chaque texte déjà passé dans Result (`past`), retrouvés par une empreinte du texte. Une annulation remet le texte sans dire à quel bloc il revient : un texte déjà vu reprend donc les blocs qu'il avait, sans rien déduire.
- Après une suppression à cheval sur plusieurs blocs, chacun garde les lignes qui lui restent : un bloc dont un marqueur est encore là n'est pas résolu.
- L'ordre de `blocks` est celui de l'ouverture. Un bloc coupé puis collé plus loin garde son rang : ne pas supposer que les places se suivent.

Échap : `DiffView` regarde en phase de capture si un élément de `OVERLAYS` (`src/lib/overlays.ts`) est ouvert, et ne se ferme pas dans ce cas. Un nouveau menu, sélecteur ou dialogue porte donc un des rôles de cette liste.

### Palettes

Neon et Kraken sont des blocs de `src/lib/styles/tokens.css`, choisis par `data-theme` et `data-palette` sur la racine. Une palette personnelle (`palettes.json`, crate `store`) n'a qu'un jeu de couleurs : `App` les pose en variables CSS sur la racine, où elles l'emportent sur `tokens.css`.

`src/lib/palette.ts` tient tout ce qu'une palette doit respecter :

- **`contrasts` est la seule liste de paires et de seuils.** Elle valide une palette personnelle avant Save, et `contrast.test.ts` la passe à Neon et Kraken. Un nouveau texte ou un nouveau fond coloré ajoute sa paire là (et dans le tableau de `docs/ux/tokens.md`), pas dans un test à part. Une palette déjà enregistrée n'est pas contrôlée de nouveau.
- **La liste des tokens vient de `tokens.css`,** lu comme texte. Une palette à laquelle il manque un token est ignorée : un token ajouté demande donc une migration de `palettes.json`, sinon toutes les palettes personnelles disparaissent du menu.
- **`usable` décide de la palette d'un thème** : une palette inconnue, supprimée ou passée de l'autre côté laisse la place à Neon. Rust garde l'identifiant tel quel et ne juge ni le côté ni les contrastes.

`store` rend une erreur, et non une liste vide, quand `palettes.json` est illisible : une écriture effacerait sinon les palettes qu'il contient.

Le fichier d'Export… et d'Import… se partage entre deux côtés :

- **Rust ouvre le sélecteur, puis lit ou écrit** (`export_palette`, `import_palette`) : le chemin choisi ne passe pas par l'interface, qui ne peut donc ni lire ni écrire un fichier de son choix. Il refuse un fichier de plus de 1 Mo et n'en juge pas le contenu.
- **`src/lib/paletteFile.ts` tient le format** et refuse ce qui n'en est pas. La palette lue devient un brouillon de `PaletteSettings`, enregistré par le même Save, donc sous les mêmes contrôles que celui d'une palette créée à la main.
- **Un token ajouté, retiré ou renommé change ce format** : il demande une nouvelle `version` et la reprise des fichiers de la précédente, sinon les palettes déjà partagées sont refusées (« Missing color »).

L'aperçu (`PalettePreview`) porte ses propres variables, `data-theme` et `data-halo`. Les règles de lueur visent donc `[data-halo="on"][data-theme="dark"]` sans exiger la racine, et le bloc sans lueur remet `--halo-blur` à zéro pour un aperçu clair sous une racine sombre.

### Coloration syntaxique

Le découpage d'un fichier en couleurs se fait dans un Web Worker : lire une grammaire puis la première ligne d'un gros langage prend jusqu'à une demi-seconde. `DiffView`, et Ours et Theirs de `ConflictPane`, partagent les modules de `src/lib/` :

- `syntax.ts` (page) : langage d'après le nom du fichier, demande au Worker (`colorize`), découpage d'une ligne en parties à afficher (`lineParts`). Il n'importe pas Shiki, qui entrerait sinon dans le paquet de la page.
- `syntax.worker.ts` puis `syntaxGrammars.ts` (Worker) : grammaires, et table `SCOPES` qui range les portées TextMate dans les six couleurs. Un langage s'ajoute dans `EXTENSIONS` et `GRAMMARS`, avec un extrait dans `syntaxGrammars.test.ts`.
- `nearRows.svelte.ts` (page) : lignes proches de la zone visible, seules colorées.

Les règles CSS `[data-syntax]` sont dans `src/app.css`.

Règles à garder :

- Un Worker ne sert qu'un fichier à la fois. Quitter le fichier arrête un Worker au travail ; seul un Worker au repos resservira. Rien d'un fichier quitté ne peut donc arriver, et une expression régulière qui s'emballe ne bloque pas le fichier suivant.
- Le diff contient tout le fichier : une seule passe suit l'état de l'ancienne et de la nouvelle version, ligne à ligne. Une ligne trop longue pour être colorée est quand même lue, car elle peut ouvrir un commentaire.
- `ConflictPane` demande ses deux versions en un seul diff sans ligne commune, Ours en lignes supprimées puis Theirs en lignes ajoutées : chacune se lit d'après elle seule, dans un seul Worker. Deux demandes `colorize` en même temps laisseraient un Worker de trop au repos.
- Les couleurs ne se posent que sur les blocs de lignes proches de la zone visible (`nearRows`) et se retirent quand ils s'éloignent : des centaines de milliers d'éléments figent la page, puis la font planter. Seule la première ligne d'un bloc est observée : toutes les lignes d'une zone sont donc aussi larges que la plus longue (`.lines`), sinon un défilement horizontal retire les couleurs du bloc. Tout changement de couleurs passe par `keepTextSelection`, sinon un texte sélectionné perd ses bouts quand les nœuds de sa ligne sont remplacés.
- Les couleurs ne changent ni les lignes ni leurs rangs : Stage, Unstage et Take this block n'en dépendent pas.
- Un fond posé sous du code coloré garde chaque `syntax-*` à 4,5:1, vérifié par `contrast.test.ts` : c'est ce qui limite à 18 % la teinte de lane des blocs de `ConflictPane`.

### Afficher un chemin

Un chemin de fichier ou de dépôt passe par `FilePath` (règle dans `docs/ux/ecrans/communs.md`, « Chemins » ; calcul dans `src/lib/pathCut.ts`), posé sur `TruncatedText`, qui porte la mesure et l'infobulle de tout texte coupé. Trois choix à garder :

- Le chemin complet est le seul texte du document, transparent, à sa place : il donne la largeur, le nom accessible et la sélection des tests. Ce qui se voit est peint par-dessus en contenu CSS (`data-text`), `aria-hidden`.
- Un seul `ResizeObserver` mesure tous les textes ensemble, et l'essai d'une coupure se mesure sur un canevas. Mesurer chaque texte dans son propre effet refait la mise en page à chaque ligne : 13 s pour un commit de 5 000 fichiers.
- L'infobulle est en `position: fixed`, placée par le script : les panneaux qui défilent la rogneraient. Un ancêtre avec `transform`, `filter` ou `container-type` la décalerait ; une ligne de liste avec un `z-index` la ferait passer sous les lignes suivantes.

### Glisser un élément à la souris

Un glisser de l'interface passe par les événements `pointer*` et `setPointerCapture` (`RebaseTodoList.svelte`, `BranchSidebar.svelte`, `CommitGraph.svelte`), jamais par le glisser-déposer HTML5 (`draggable`, `drag*`) : dans Tauri, celui-ci ne fonctionne pas sous Windows tant que `dragDropEnabled` garde sa valeur par défaut, et les e2e, joués dans Chromium, ne le montreraient pas.

### Confirmer un force push

La confirmation est un état d'`App.svelte` (`forcePush` : `reading`, `armed`, `sending`), pas un dialogue. Trois règles la protègent :

- Le bail de `--force-with-lease` est `view.expected`, lu au premier clic et jamais relu pour l'envoi. Au second clic, `get_force_push_check` est relu seulement pour comparer (`sameRewrite`) : une différence annule, elle ne met pas le bail à jour.
- `forceKey` résume ce dont la confirmation dépend (ouverture du dépôt, écran, diff ouvert ou non, branche courante, sommets local et distant, blocages). Un nouvel écran posé par-dessus `History`, ou un nouveau blocage de Push, s'ajoute à `forceKey`.
- Rien ne bouge entre les deux clics : `ForcePushWarning` se pose par-dessus le contenu, jamais par `--banner-h`, et `PushButton` élargi couvre toujours sa place au repos : il s'étend des deux côtés quand le groupe de boutons de la `Toolbar` est centré, vers la gauche seulement quand la largeur manque (1280×720).

`PushButton` écoute Échap, les clics et le focus sur la fenêtre, en capture, tant que la confirmation est en attente : sous WebKit, un clic ne donne pas le focus au bouton.

### Afficher un message de commit

Un message de commit reste brut dans le cœur, le contrat et l'état de l'interface. Tout endroit qui l'affiche en lecture, nom accessible compris, le passe par `withEmoji` (`src/lib/gitmoji.ts`) au moment du rendu, jamais avant : un texte converti plus tôt pourrait finir dans un champ de saisie, dans la recherche ou dans un message écrit par Git. La table des codes est une copie de la liste officielle, à compléter à la main quand gitmoji en ajoute un ; le paquet npm `gitmojis` (3.15.0) est en retard sur elle.
