# Revue S-105 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/ConflictPane.test.ts` | ✅ 37 / 37 |
| `pnpm test:js src/lib/screens/ConflictResolver.test.ts` | ✅ 24 / 24 |
| `pnpm e2e e2e/conflict-resolver.spec.ts` | ✅ 49 / 49, aux deux tailles (1500×900, 1280×720) |
| Lecture du diff : CSS, `follow` / `setTop`, `take`, `edited`, `sideStarts` | aucun défaut trouvé |
| Mutation hors dépôt | non lancée : `sed -i` est refusé par le hook et la copie jetable n'a pas pu être modifiée. Preuve par lecture des assertions, voir ci-dessous. |

Aucun serveur n'est resté actif (`pgrep` vide).

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| resoudre-les-conflits CA-2 (flèches alignent, y compris après saisie) | couvert | `ConflictPane.test.ts` « each arrow aligns the three zones… » (19, 19, 23) et « aligns Result too after it was edited… » (19, 19, 24). `ConflictPane.svelte:146` appelle `align(current, true)` sans condition. e2e : flèche Next, `[87, 87, 91]`. |
| CA-24 (ouverture sur le 1er bloc, 3 lignes de contexte, plancher ligne 1, défilement lié sans rebond, fichier suivant) | couvert | Unitaires : 120 donne 117, bloc avant la ligne 4 donne la ligne 1, défilement lié. `ConflictResolver.test.ts` « opens the next conflicted file aligned… » : `scrollTop` vaut 116 × 20, donc 0 si rien n'était aligné ; il échoue sans alignement. e2e : `[37, 37, 37]` sur un vrai rendu, puis molette dans Ours, les trois zones restent à la même ligne. |
| CA-25 (Take saute au prochain bloc, rang affiché, édition clavier = pas de saut, scénario des 4 blocs) | couvert | Tests « jumps to the next block below », « goes back to the first block left above », « follows the 4 blocks scenario », « the Take that follows a Take without typing aligns again ». e2e : « Conflict 3 / 3 », puis après édition « Conflict 1 / 3 » avec première ligne inchangée. |
| CA-26 (aucun saut sans bloc restant, après Take all, ni pour un fichier non fusionnable) | couvert | Tests « does not move after… » et e2e (dernier Take, puis Take all ours). Pour un fichier non fusionnable, `ConflictPane.svelte` n'affiche aucune zone (`{#if !content.mergeable}`) et `onMount` n'aligne que s'il y a des blocs : la tenue du critère vient de la construction. |

Jugement des tests sans rouge probant :
- **Tests d'absence de mouvement** (édition clavier, dernier Take, Take all) : ils ne sont pas vides. Ils fixent `scrollTop` à 60 par `scrollAll(60)`, puis exigent `[4, 4, 4]`. Un code qui alignerait quand même donnerait `[19, …]` ou `[30, …]` et ferait échouer ces tests. Ils prouvent bien l'absence de saut.
- **Test « aligns nothing for a file that is not mergeable »** : il est vrai par construction, puisqu'aucune zone n'existe. C'est faible, mais rien ne peut s'aligner, donc je ne le classe pas bloquant.
- **Tests ajoutés après le code** : les valeurs attendues sont calculées à la main depuis la spec (ligne de bloc moins 3) et ne dépendent pas du code. L'e2e les confirme sur un vrai rendu.

## Interface
Je n'ai pas pris de capture à part. L'e2e mesure les trois zones aux deux tailles, et le diff CSS se limite à `--line: 18px` (valeur inchangée), `white-space: pre` et `overflow: auto` sur le `textarea`. Ce dernier ajout est celui que `stack.md` exige (pas de retour à la ligne). Aucune couleur, police ni disposition ne change.

| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| ConflictResolver · ouverture, premier bloc sous la ligne 4 · 1500×900 | conforme | — |
| ConflictResolver · ouverture, premier bloc sous la ligne 4 · 1280×720 | conforme | — |
| ConflictResolver · défilement lié (molette) · 1500×900 et 1280×720 | conforme | — |
| ConflictResolver · flèches « Conflict i / n » · 1500×900 et 1280×720 | conforme | — |
| ConflictResolver · Take sans puis avec édition clavier · 1500×900 et 1280×720 | conforme | — |
| ConflictResolver · dernier Take, Take all ours · 1500×900 et 1280×720 | conforme | — |
| ConflictResolver · premier bloc avant la ligne 4, fichier suivant, non fusionnable · 1500×900 et 1280×720 | conforme (tests unitaires seulement, pas d'e2e) | — |

## Problèmes
Aucun bloquant, aucun mineur.

Périmètre vérifié :
- Aucune dépendance ajoutée.
- Pas de Rust, ni de contrat, ni de `bindings.ts`.
- Pas de modification de `ux.md`, `ux/` ni `stack.md`.
- `sideStarts` s'ajoute à `src/lib/conflictBlocks.ts` sans toucher aux fonctions existantes.
- Aucune couleur brute.
- La fixture `fixtures/conflict-merge-long.sh` s'appelle par son interpréteur.

Documentation : la puce de `README.md` décrit la position de défilement. Elle garde la précision « numéro d'origine du bloc courant », cite la nouvelle fixture et la liste des tests. Aucune variable d'environnement ni commande nouvelle.

## Pour l'humain
RAS
