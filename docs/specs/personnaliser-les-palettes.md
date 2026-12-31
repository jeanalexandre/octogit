# Spec : Personnaliser les palettes

## Objectif
Je travaille avec mes propres couleurs, d'interface et de syntaxe, sans jamais perdre en lisibilité. « Edit palettes… », dans le menu de `ThemeSwitch`, ouvre `PaletteSettings` : je pars d'une palette existante, je règle ses couleurs devant un aperçu, et je ne peux l'enregistrer que si tous les contrastes sont tenus. Un fichier JSON la porte chez un collègue ou sur une autre machine.
- Jobs servis : J-15

## Périmètre
- **Inclus :** création, modification, renommage et suppression de palettes personnelles ; couleurs d'interface et de syntaxe ; aperçu ; contrastes garantis ; choix d'une palette personnelle pour le thème sombre ou pour le thème clair ; export et import d'une palette par un fichier JSON.
- **Exclu :**
  - Choix du thème, de la palette de chaque thème et du Halo → `docs/specs/choisir-l-apparence.md`.
  - Export de plusieurs palettes à la fois ; import par glisser-déposer ou depuis une adresse ; import d'un thème d'un autre outil (VS Code, GitKraken).
  - Export du choix du thème ou de l'état du Halo : ce ne sont pas des couleurs.
  - Modification ou suppression de Neon et de Kraken.
  - Thème de syntaxe choisi à part : la syntaxe est une partie de la palette.
  - Palette à deux variantes, sombre et claire : une palette personnelle a un seul jeu de couleurs.
  - Correction automatique des couleurs non conformes, transparence, police et taille.

## Critères d'acceptation
- **CA-1** : Étant donné le menu de `ThemeSwitch`, quand je choisis « Edit palettes… », alors l'écran `PaletteSettings` s'ouvre. À gauche : Neon et Kraken en lecture seule, une entrée pour leur côté sombre et une pour leur côté clair, puis mes palettes par ordre alphabétique, avec New palette et Delete palette. À droite : nom, couleurs, contrastes et aperçu. Échap revient à `History`, avec la même sélection et le même défilement.
- **CA-2** : Étant donné New palette, quand je choisis une palette de départ (Neon sombre, Neon clair, Kraken sombre, Kraken clair ou une des miennes), alors un brouillon s'ouvre avec toutes ses couleurs. Dès que je lui donne un nom, je peux l'enregistrer sans rien changer d'autre.
- **CA-3** : Une palette a deux parties : Interface (les 22 tokens de `docs/ux/tokens.md` hors `syntax-*`) et Syntax (les 6 tokens `syntax-*`). Chaque couleur se règle par un sélecteur ou par un champ `#rrggbb`. « Copy from… » remplace toutes les couleurs d'une seule des deux parties par celles d'une autre palette.
- **CA-4** : À chaque changement de couleur, l'aperçu (lignes du graphe avec étiquettes et nœuds, boutons, statuts de fichier, extrait de diff coloré) et la liste des contrastes insuffisants suivent aussitôt ; une saisie qui n'est pas encore un `#rrggbb` valide y laisse la dernière couleur valide. Chaque ligne de la liste nomme les deux couleurs, le contraste mesuré, arrondi vers le bas, et le contraste requis : « muted on selection: 3.9:1, 4.5:1 required ». Leur nombre s'affiche au-dessus de la liste et il est annoncé aux technologies d'assistance quand il change. Le reste de l'application ne prend les couleurs qu'après Save.
- **CA-5** : Une palette ne s'enregistre que si elle respecte toutes les paires et tous les seuils garantis pour Neon et Kraken (4,5:1 pour le texte et la syntaxe, 3:1 pour lanes, nœuds, focus, icônes et bordures de contrôle), teintes dérivées comprises : lignes de lane, au repos et survolées, résultats de recherche, sélection, lignes et mots d'un diff, blocs d'un conflit (liste dans `docs/ux/tokens.md`). Tant qu'une paire échoue, que le nom est vide ou déjà pris (casse ignorée ; « Neon », « Kraken » et les noms de leurs entrées, comme « Neon dark », compris) ou qu'une couleur n'est pas un `#rrggbb` valide, Save est désactivé, avec une seule raison en infobulle. Le contrôle a lieu à l'enregistrement ; il n'est pas refait au lancement.
- **CA-6** : Une palette est sombre quand le blanc contraste plus que le noir avec sa couleur `surface`, claire sinon. L'éditeur affiche « Dark palette » ou « Light palette » et le met à jour pendant l'édition. Une palette sombre est proposée sous « Dark palette » du menu de `ThemeSwitch`, une palette claire sous « Light palette ».
- **CA-7** : Étant donné une de mes palettes sombres active et la case Halo cochée, alors la lueur s'affiche aux mêmes endroits qu'avec Neon, dans les couleurs de ma palette. Avec une palette claire, aucune lueur ne s'affiche. L'aperçu suit la même règle.
- **CA-8** : Enregistrer une palette utilisée change toute l'interface aussitôt, contrôles natifs compris. Si son fond passe de sombre à clair ou l'inverse, elle change de groupe dans le menu et le thème qui l'utilisait revient à Neon ; l'éditeur l'annonce avant Save.
- **CA-9** : Delete palette demande confirmation en nommant la palette. Un thème qui l'utilisait revient à Neon. Quitter l'écran ou changer de palette avec des modifications non enregistrées propose Save, Discard et Cancel ; Save y est désactivé dans les mêmes cas que dans l'éditeur. Les raccourcis qui ouvrent un dépôt, un clone ou les profils sont sans effet tant que l'écran est ouvert.
- **CA-10** : Mes palettes et leur choix par thème sont retrouvés au lancement suivant. Un échec d'écriture s'affiche dans un `Toast` d'erreur et garde le brouillon. Une palette choisie mais absente ou illisible dans les données laisse Octogit s'ouvrir avec Neon ; un fichier de palettes illisible n'est jamais écrasé.
- **CA-11** : Tout l'écran s'utilise au clavier seul, avec un focus visible, et reste lisible quelles que soient les couleurs du brouillon.
- **CA-12** : Étant donné une de mes palettes enregistrée et affichée, quand je choisis Export…, alors le sélecteur de fichier du système propose `<nom>.json`, sans les caractères interdits dans un nom de fichier (« palette.json » s'il n'en reste rien), et le fichier est écrit à l'endroit choisi. Annuler n'écrit rien ; un échec d'écriture s'affiche dans un `Toast` d'erreur. Export… est désactivé, raison en infobulle, pour Neon et Kraken (« Built-in palettes cannot be exported. ») et pour un brouillon non enregistré (« Save changes first. »).
- **CA-13** : Le fichier contient seulement le format et sa version, le nom et les 28 couleurs (« Fichier d'une palette », plus bas). Exporter puis importer une palette redonne les mêmes couleurs et le même nom.
- **CA-14** : Étant donné un fichier valide aux contrastes suffisants, quand je choisis Import…, alors la palette est enregistrée, sélectionnée dans la liste et proposée dans le menu de `ThemeSwitch`, sous le thème que donne son fond. Les palettes utilisées ne changent pas. Annuler le sélecteur ne change rien.
- **CA-15** : Étant donné un fichier valide dont au moins un contraste est insuffisant, avec les mêmes paires et les mêmes seuils que dans l'éditeur (CA-5), alors la palette s'ouvre comme brouillon avec la liste des contrastes insuffisants. Rien n'est enregistré tant que Save est désactivé, et la quitter suit la règle des modifications non enregistrées (CA-9).
- **CA-16** : Si le nom du fichier importé est déjà pris (casse ignorée ; Neon, Kraken et les noms de leurs entrées compris), la palette prend le premier nom libre : « Ocean 2 », puis « Ocean 3 ». Aucune palette existante n'est remplacée.
- **CA-17** : Un fichier de plus de 1 Mo (refusé sans être lu), illisible, qui n'est pas du JSON, qui n'est pas une palette Octogit, d'une version de format plus récente, sans nom, ou avec une couleur manquante ou différente de `#rrggbb` est refusé par un `Toast` d'erreur qui nomme la première cause, dans cet ordre (« Missing color: interface.muted. »). Rien n'est enregistré et l'écran ne change pas. Un champ inconnu est ignoré. Aucune valeur du fichier n'est interprétée comme du HTML ou du CSS.
- **CA-18** : Étant donné un brouillon aux modifications non enregistrées, Import… propose d'abord Save, Discard et Cancel (CA-9). L'écran ne répond pas tant que le sélecteur du système est ouvert ; le focus revient ensuite sur le bouton.

## Fichier d'une palette
```json
{
  "format": "octogit-palette",
  "version": 1,
  "name": "Ocean",
  "interface": { "surface": "#141518", "surface-raised": "#1b1c20", "lane-1": "#6b9cff" },
  "syntax": { "keyword": "#c4a5ff", "comment": "#a2a5ad" }
}
```
Exemple abrégé : les 22 clés de `interface` et les 6 clés de `syntax` sont obligatoires, au nom exact des tokens de `docs/ux/tokens.md` (`syntax-keyword` devient `syntax.keyword`).

## Interface
- Écrans concernés : `PaletteSettings` (`docs/ux/ecrans/palette-settings.md`), `History` (`ThemeSwitch`, `docs/ux/ecrans/communs.md`).
- Composants utilisés : `ThemeSwitch`, `PaletteMenu`, `PalettePreview`, `RefLabel`, `CommitNode`, `Toast`.
