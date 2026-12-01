**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js` sur `columnWidths.test.ts`, `graphWidth.test.ts`, `CommitGraph.test.ts`, `History.test.ts` | ✅ 179 tests |
| `pnpm test:rs -p octogit-store ca_19` | ✅ 2 tests |
| `pnpm e2e` sur `column-widths.spec.ts`, `graph-width.spec.ts`, `refs-column.spec.ts` | ✅ 41 tests |
| Script jetable de mesures (`/private/tmp/claude-501/scratch-s97/shots.mjs`) : 3 tailles, thèmes sombre et clair, refs/auteur/date/SHA réglées, panneau de droite ouvert, saisie en ligne, SHA masquée | ✅ voir « Interface » |

Le `git status` n'a pas bougé après mes commandes. Rien ne tourne plus sur le port 1421.

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| organiser-l-espace CA-13 | couvert | `graphWidth.test.ts` (borne `maxGraphWidth` / `clampGraphWidth`), `CommitGraph.test.ts`, e2e `graph-width.spec.ts` « glisser le séparateur au plus large laisse 200 px au message » aux 3 tailles, gardé par dépôt après rechargement. Code : `CommitGraph.svelte` (`graphCap`, `graphWidth`). |
| organiser-l-espace CA-14 | couvert (avec la décision de l'humain) | `refs-column.spec.ts` : exactement 180 px à 1500 et 1920 px, « moins de 180 px et message à 200 px » à 1280 px. |
| organiser-l-espace CA-17 | couvert | e2e `branch.spec.ts` : refs à 180 px et à 260 px, champ par-dessus le graphe, nom entier, colonne inchangée. Test unitaire `--refs-width` (voir plus bas). |
| organiser-l-espace CA-19 | couvert | e2e `column-widths.spec.ts` : rien d'écrit avant la fin du geste, écriture à la fin, `version` 7, rechargement, autre dépôt, graphe propre à chaque dépôt. Rust : `crates/store/src/lib.rs` (version 7, autres champs conservés, `preferences-v6.json` lu sans perte). `src-tauri` `preferences.rs` : nom inconnu ignoré. |
| organiser-l-espace CA-20 | couvert | unitaire (`CommitGraph.test.ts`, double-clic, `oncolumnwidth` appelé sans la clé) et e2e (refs 260 → 180, auteur/date/SHA → défauts, `column_widths` effacé du fichier). |
| organiser-l-espace CA-21 | couvert | e2e : glisser −1000 s'arrête à la largeur mesurée du titre, +3000 s'arrête à message = 200 px, pour chaque colonne ; flèches dans les mêmes bornes ; unitaire avec repli sous jsdom. |
| organiser-l-espace CA-23 | couvert | e2e aux 3 tailles : message à 200 px, colonnes ≥ titre, `scrollWidth ≤ clientWidth`, `preferences.json` non réécrit, largeurs retrouvées en rélargissant et après rechargement. Test dédié à 1280 px avec panneau ouvert et colonnes à 500 px. |

Tests sans rouge constaté :
- **`src-tauri` CA-19** (`preferences.rs`, nom inconnu ignoré) : preuve tenue. Le test écrit `weight` dans le fichier brut, puis relit et vérifie que seules les colonnes connues reviennent. Une lecture qui renverrait aussi les noms inconnus le ferait échouer. Il vérifie aussi les largeurs nulles et la liste vide.
- **E2E nouveaux** (`column-widths.spec.ts` et adaptations) : preuve tenue. Les assertions portent sur des valeurs précises qui échoueraient si le critère n'était pas tenu : 200 px, largeur du titre mesurée, valeurs du fichier `preferences.json`. Les e2e sont verts sur le code actuel. Les trois adaptations de `deselect.spec.ts`, `panel.spec.ts` et `branch-manage.spec.ts` / `checkout.spec.ts` gardent leur objet. Les assertions deviennent « au moins » ou fixent la taille de fenêtre, justifiées par CA-23 ; la somme message + gain reste vérifiée à 340 px.
- **Test unitaire CommitGraph « CA-17: the grid exposes the real refs column width »** : prouve que la grille expose bien `--refs-width: 260px`. Le CSS de `RefLabel` s'appuie dessus (`max-width: calc(var(--refs-width, 180px) - 16px)`). Le comportement complet est prouvé par l'e2e CA-17 à 260 px (colonne mesurée à 260 px, champ qui dépasse, élément du dessus = `INPUT`). Le test unitaire seul est mince, mais le critère est couvert.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · défaut · 1500×900 | conforme : colonnes 180/160/110/76, message 320, aucun défilement horizontal | — |
| History · défaut, thème sombre · 1920×1080 | conforme : 180/160/110/76, message 740 | — |
| History · panneau de droite ouvert, défauts · 1280×720 | conforme à la décision de l'humain : refs 151, auteur 127, date 86, SHA 62, message 200 | — |
| History · colonnes réglées à 500 px, panneau ouvert · 1280×720 | conforme : colonnes rétrécies ensemble (139/110/91/86), message 200, `scrollWidth = clientWidth` | — |
| History · refs 260, auteur 220, sombre, focus sur le bord de Date · 1500×900 | conforme : message 200, aucun défilement horizontal ; le focus se pose sur le séparateur de Date | — |
| History · saisie en ligne, refs à 260 · 1500×900 | conforme : colonne à 260 px, message 240 | — |
| History · SHA masquée puis réaffichée · 1500×900 | conforme : 3 colonnes sans SHA ; SHA retrouve 120 px (e2e) | — |

Je n'ai pas pu ouvrir les captures : la lecture hors du projet est bloquée. Je me suis appuyé sur les mesures de géométrie et les attributs ARIA lus dans le navigateur, et sur le code CSS du repère. Il utilise `--border` et `--focus`, donc aucune couleur nouvelle. Le contraste, le ton des textes et l'alignement visuel fin sont lus dans le code, non vus. Le focus visible est défini (`.resizer:focus-visible`, outline 2 px `--focus`).

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun bloquant. Périmètre respecté : pas de dépendance ajoutée, `ux.md`, `stack.md` et `ux/` intacts, aucune couleur brute ajoutée, `bindings.ts` conforme à la sortie du générateur. Contrats ajoutés comme prévus par la fiche : `get_column_widths`, `set_column_widths`, `column_widths`, version 7. | — |

## Pour l'humain
- **pour information** : je n'ai pas vu les captures de l'interface, la lecture des images hors du projet étant bloquée dans cette session. Les vérifications visuelles se sont faites par mesures de géométrie. Un coup d'œil humain sur le repère de glisser (trait fin de 1 px, 7 px de zone à saisir) en thème clair et sombre reste utile.
