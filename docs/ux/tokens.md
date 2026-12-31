# Tokens : Octogit

> Extrait de `docs/ux.md` (« Direction visuelle ») le 06/11/2026, amendé le 28/11/2026 (`Toast`) et le 30/11/2026 (`rebase-squash`). Seule source des couleurs du code, palettes personnelles mises à part : ce sont des données de l'utilisateur (`docs/specs/personnaliser-les-palettes.md`). Maquettes : `docs/ux/direction/neon.html`, `docs/ux/direction/neon-kraken.html`.

| Token | Neon sombre | Neon clair | Kraken sombre | Kraken clair | Rôle |
|---|---|---|---|---|---|
| `surface` | `#141518` | `#ffffff` | `#12151c` | `#fbfcfe` | fond du graphe, champs |
| `surface-raised` | `#1b1c20` | `#f7f8fa` | `#1a1f29` | `#f1f3f8` | barre d'outils, barre latérale, panneau, cartes |
| `border` | `#2a2c31` | `#e3e6eb` | `#2a3140` | `#dde1ea` | séparateurs décoratifs |
| `border-strong` | `#7a7e88` | `#7b818c` | `#7c8699` | `#707a8a` | champs, cases, étiquettes de tag |
| `ink` | `#e8e9ec` | `#1f2328` | `#e6e9ef` | `#161a22` | texte principal |
| `muted` | `#a2a5ad` | `#5c6370` | `#9aa3b2` | `#566070` | texte secondaire (dates, compteurs, dossiers d'un chemin de fichier, chemins de dépôt) ; le nom du fichier est en `ink` |
| `brand` | `#2563eb` | `#2563eb` | `#2dd4bf` | `#0f766e` | action principale, segment actif, compteur de Push |
| `on-brand` | `#ffffff` | `#ffffff` | `#062b27` | `#ffffff` | texte sur `brand` |
| `link` | `#6ea0ff` | `#1d5bd8` | `#5eead4` | `#0f6b64` | actions texte (Stage all, Details) |
| `selection` | `#1f2b45` | `#e6eeff` | `#25324a` | `#dbe4f7` | élément sélectionné |
| `focus` | `#5b8def` | `#2563eb` | `#5eead4` | `#0b8479` | focus clavier, volet actif |
| `success` | `#4ade80` | `#126b31` | `#4ade80` | `#11692f` | identité conforme, statut A |
| `warning` | `#f5a524` | `#9a4708` | `#fbbf24` | `#8a5300` | statut M, opération en cours |
| `danger` | `#f87171` | `#c81e1e` | `#f87171` | `#b91c1c` | identité non conforme, perte, erreur |
| `lane-1`…`lane-6` | `#6b9cff #2ec4b0 #f5a524 #f472b6 #b38cff #5fd068` | `#1d4ed8 #0f766e #9a4708 #be185d #6d28d9 #126b31` | `#22d3ee #a78bfa #f472b6 #facc15 #fb923c #4ade80` | `#0e7490 #6d28d9 #be185d #8a5300 #b03a0a #11692f` | lanes, dans l'ordre puis cycliques |
| `rebase-squash` | `#c084fc` | `#7e22ce` | `#d8b4fe` | `#7e22ce` | action squash et fixup de `InteractiveRebase` (30/11/2026) |
| `on-label` | `#111316` | `#ffffff` | `#0b0e14` | `#ffffff` | texte sur étiquette pleine et pastille de statut, initiales et icône d'un nœud |
| `syntax-keyword` | `#c4a5ff` | `#6d28d9` | `#bba6fb` | `#6d28d9` | mots-clés |
| `syntax-string` | `#5fd4c4` | `#0b5f58` | `#5eead4` | `#0c5c56` | chaînes |
| `syntax-number` | `#f5b04a` | `#8a3f07` | `#fb9f55` | `#8a3408` | nombres et constantes |
| `syntax-function` | `#8ab4ff` | `#1d4ed8` | `#5cc8f5` | `#0b5a72` | fonctions |
| `syntax-type` | `#f48fc4` | `#a8174f` | `#f58fc6` | `#a5164d` | types, balises |
| `syntax-comment` | `#a2a5ad` | `#565d69` | `#a3acba` | `#505a69` | commentaires |

- **Dérivés** : teinte de ligne = lane à 10 % (clair) ou 14 % (sombre) sur `surface`, 18 % ou 24 % au survol ; résultat de recherche = `focus` à 28 % sur `surface` ; remplissage de nœud (commit et stash) = couleur de la lane, sans mélange ; bandeau conforme = `success` à 12 % sur `surface-raised`. Paires vérifiées en AA, teintes comprises : liste et exceptions ci-dessous. `border-strong` et `focus` atteignent 3:1 sur `surface`, `surface-raised` et `selection` ; `ink`, `muted` et `link` atteignent 4,5:1 sur `selection` (révision du 26/11/2026).
- **Palette sombre ou claire** : une palette est sombre quand le blanc contraste plus que le noir avec sa couleur `surface`, claire sinon. Ce côté décide du thème où elle se choisit, de l'opacité des teintes de ligne et du Halo.
- **Contrastes exigés d'une palette** : la même liste vaut pour Neon, Kraken et les palettes personnelles, qui ne s'enregistrent pas sans la tenir. Dans le code, elle n'est écrite qu'une fois : `contrasts` de `src/lib/palette.ts`.

  | Couleur | Sur | Requis |
  |---|---|---|
  | `ink`, `muted`, `link`, `danger`, `rebase-squash` | `surface`, `surface-raised`, `selection` | 4,5:1 |
  | `success`, `warning` | `surface`, `surface-raised` | 4,5:1 |
  | `success`, `warning` (icônes) | `selection` | 3:1 |
  | `syntax-*` | `surface`, `surface-raised` | 4,5:1 |
  | `on-brand` | `brand` | 4,5:1 |
  | `on-label` | `lane-1`…`lane-6`, `danger` | 4,5:1 |
  | `lane-1`…`lane-6`, `border-strong`, `focus` | `surface`, `surface-raised`, `selection` | 3:1 |
  | `brand` (icône du thème actif) | `surface-raised` | 3:1 |
  | `ink`, `muted`, `danger` | ligne de chaque lane : lane à 14 % (sombre) ou 10 % (clair) sur `surface` | 4,5:1 |
  | `focus` ; `success`, `warning`, `link` (icônes de statut) | ligne de chaque lane | 3:1 |
  | chaque lane | sa propre ligne | 3:1 |
  | `ink` | ligne survolée de chaque lane : lane à 24 % (sombre) ou 18 % (clair) sur `surface` | 4,5:1 |
  | `focus` ; `success`, `warning`, `danger`, `link`, `muted` (icônes de statut) | ligne survolée de chaque lane | 3:1 |
  | `ink` | résultat de recherche : `focus` à 28 % sur `surface` | 4,5:1 |
  | `focus` | résultat de recherche | 3:1 |
  | `ink`, `success` | bandeau conforme : `success` à 12 % sur `surface-raised` | 4,5:1 |
  | `ink`, `syntax-*` | ligne ajoutée ou supprimée d'un diff : `success` ou `danger` à 18 % sur `surface` | 4,5:1 |
  | `muted` (numéros de ligne) | ligne ajoutée d'un diff | 4,5:1 |
  | `focus` (focus clavier, ligne choisie) | ligne ajoutée ou supprimée d'un diff | 3:1 |
  | `ink` | mot modifié : la même couleur à 30 % par-dessus le fond de la ligne | 4,5:1 |
  | `ink`, `syntax-*` | bloc d'un conflit : chaque lane à 18 % sur `surface-raised` | 4,5:1 |

  Hors de la liste, car Neon ou Kraken ne tiennent pas le seuil : les textes en `muted` et en `danger` sur une ligne survolée ou un résultat de recherche, les numéros de ligne en `muted` sur une ligne supprimée d'un diff (4,5:1), et la case de sélection en `border-strong` sur une ligne ajoutée ou supprimée d'un diff (3:1).

- **Mot modifié dans un diff** : aucun token nouveau. Fond de la ligne = `success` (ajoutée) ou `danger` (supprimée) à 18 % sur `surface` ; fond du mot = la même couleur à 30 % par-dessus le fond de la ligne. Contrastes vérifiés dans les quatre combinaisons : `ink` sur le mot de 5,3:1 à 8,5:1 (4,5:1 requis) ; fond du mot sur fond de la ligne de 1,5:1 à 2:1. À 40 %, `ink` passerait sous 4,5:1 en sombre sur `success`.
- **Bande d'aperçu d'un diff** : aucun token nouveau. Marques pleines sur `surface` : `danger` (ligne supprimée, moitié gauche), `success` (ligne ajoutée, moitié droite) ; la moitié occupée les distingue sans la couleur. Cadre de la partie affichée : trait `ink` de 1 px, fond `ink` à 14 %. Dans `ConflictPane`, mêmes règles et même cadre : `warning` (bloc à résoudre, toute la largeur) et `success` (bloc résolu, moitié droite).
- **Coloration syntaxique d'un diff** : `syntax-*` sur le fond de la ligne (`surface`, ou `success` / `danger` à 18 % sur `surface`). Contrastes vérifiés dans les quatre combinaisons (4,5:1 requis) : de 6,6:1 à 12,4:1 sur une ligne inchangée, de 5:1 à 8,5:1 sur une ligne ajoutée, de 4,9:1 à 9,5:1 sur une ligne supprimée. Un mot modifié s'écrit en `ink`, jamais dans une couleur de syntaxe : son fond plus soutenu n'est vérifié que pour `ink`.
- **`Toast`** (28/11/2026, couleurs par type le 07/12/2026) : aucun token nouveau. Fond `surface-raised`, texte du message `ink`, lien « Details » `link`, bouton de fermeture `muted`. Barre de 4 px sur le bord gauche et icône de 16 px de la même couleur : `success` pour Fetch, Pull, Push réussis, `danger` pour un refus ou une erreur, `warning` pour hors ligne ; « Already up to date. » : icône `muted`, sans barre. La couleur n'est jamais le seul signal (l'icône porte le sens). Contrastes vérifiés sur `surface-raised` dans les quatre combinaisons (Neon sombre, Neon clair, Kraken sombre, Kraken clair) : `ink` de 13,6:1 à 15,7:1 et `link` de 5,6:1 à 11,2:1 (4,5:1 requis) ; `muted` de 5,7:1 à 6,9:1 (3:1 requis pour les icônes) ; `success` de 6,1:1 à 9,8:1, `warning` de 5,7:1 à 9,9:1, `danger` de 5,4:1 à 6,2:1 (3:1 requis pour la barre et l'icône) ; le Halo ne change aucun fond.
- **Couleurs d'action du rebase interactif** (30/11/2026) : pick `ink`, reword `link`, squash et fixup `rebase-squash` (barre de fixup à 50 %), drop `danger`. `rebase-squash` atteint 4,5:1 sur `surface`, `surface-raised` et `selection` dans les quatre combinaisons (de 5,3:1 à 10,3:1).
- **Couleurs de profil** : les 6 couleurs de lanes (`lane-1`…`lane-6`) de la palette active, au choix ; la pastille du profil (liste de `ProfileSettings`, `ProfileBadge`) suit le thème et la palette.
