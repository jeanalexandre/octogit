# PaletteSettings

- **Accès** : « Edit palettes… », en fin de menu de `ThemeSwitch` ; Échap ou History revient à `History`, avec la même sélection et le même défilement
- **En haut, à droite** : Import…, Export… (palette affichée) ; jamais sous un `Toast` d'erreur, qui s'ouvre en bas à gauche
- **À gauche** : Neon et Kraken, sombre et clair, en lecture seule, puis les palettes personnelles par ordre alphabétique ; New palette (choix d'une palette de départ), Delete palette. L'écran s'ouvre sur la palette du thème affiché
- **À droite** : Name et Save ; « Dark palette » ou « Light palette », selon `surface` ; deux groupes de couleurs, Interface (22 tokens) et Syntax (6), chacun avec « Copy from… » ; une couleur par ligne, sélecteur et champ `#rrggbb` ; aperçu et contrastes insuffisants, toujours visibles à côté des couleurs
- **Couleurs** : seul l'aperçu prend celles du brouillon ; le reste de l'écran garde la palette active, donc reste lisible
- **États** :
  - lecture seule (Neon, Kraken) : aucun champ modifiable, ni Save ni « Copy from… » ; Delete palette désactivé (« Neon and Kraken cannot be deleted. »)
  - nouvelle palette : toutes les couleurs de départ, nom vide ; Delete palette désactivé (« This palette is not saved yet. »)
  - Save désactivé, une seule raison en infobulle, dans cet ordre : « Name is required. », « A palette named “Ocean” already exists. », « ink is not a valid #rrggbb color. », « 3 contrasts are too low. »
  - contrastes insuffisants : leur nombre, « 3 contrasts are too low. », annoncé quand il change, puis une ligne par paire, « muted on selection: 3.9:1, 4.5:1 required » ; aucun : « Every contrast is high enough. »
  - passage de sombre à clair, ou l'inverse : « After Save, this palette moves to “Light palette” and the dark theme goes back to Neon. » (sans la fin si aucun thème ne l'utilise)
  - modifications non enregistrées, en quittant l'écran ou en changeant de palette : « Discard changes to palette Ocean? » (Cancel, Discard, Save)
  - suppression : « Delete palette Ocean? », avec le thème qui revient à Neon
  - échec d'écriture : `Toast` d'erreur, brouillon gardé
  - Export… : sélecteur du système, `<nom>.json` proposé ; désactivé pour Neon et Kraken (« Built-in palettes cannot be exported. ») et pour un brouillon non enregistré (« Save changes first. ») ; échec : `Toast` d'erreur, « The palette could not be exported: » et la cause
  - Import… : sélecteur du système, après « Discard changes to palette Ocean? » si le brouillon a des modifications non enregistrées ; la palette est enregistrée et sélectionnée, sous le premier nom libre (« Ocean 2 ») ; contraste insuffisant : elle s'ouvre comme brouillon non enregistré, avec la liste des contrastes
  - fichier refusé : `Toast` d'erreur avec la première cause, écran inchangé : « This file is larger than 1 MB. », « This file could not be read: » et la cause, « This file is not JSON. », « This file is not an Octogit palette. », « This palette comes from a newer version of Octogit. », « This palette has no name. », « Missing color: interface.muted. », « Invalid color: syntax.keyword is not #rrggbb. »
  - sélecteur du système ouvert : l'écran attend sa réponse, puis le focus revient sur le bouton
- **Maquette** : aucune

## Composants
| Composant | Rôle | Écrans | Variantes et états |
|---|---|---|---|
| `PaletteMenu` | Bouton qui ouvre la liste des palettes à reprendre (New palette, « Copy from… ») | PaletteSettings | fermé · ouvert |
| `PalettePreview` | Lignes du graphe avec étiquettes et nœuds, boutons, statuts de fichier et extrait de diff coloré, dans les couleurs du brouillon ; rien d'interactif | PaletteSettings | sombre · sombre avec Halo · clair (jamais de lueur) |
