**Verdict : validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur refLabels, laneBranch, RefLabel, CommitGraph, History (211 tests) | ✅ |
| Contre-épreuve hors dépôt (copie, `displayName` rendue neutre) | ❌ attendu : 4 tests échouent (refLabels, RefLabel ×2, CommitGraph), donc ils prouvent le texte sans « origin/ » |
| `pnpm e2e` sur fetch, refs, refs-column, sync (33 tests) | ✅ |
| Captures Playwright (scratchpad) : fixtures `refs` et `recall`, 1500×900 et 1280×720, clair et sombre, survol | ✅ |
| `git status` après revue | inchangé, aucun processus laissé |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-3 | couvert | `e2e/fetch.spec.ts` : `origin/fresh` affiché « fresh », variante `remote`, `title` `origin/fresh`, aucune étiquette ne contient « origin/fresh ». Le `labelOf` est un texte exact (regex `^…$`) : il aurait échoué avec l'ancien texte. |
| explorer-l-historique CA-8 | couvert | `displayName` (`refLabels.test.ts`) et `RefLabel.test.ts` : texte sans « origin/ », nuage avant le nom, préfixe gardé pour `upstream/`, gestes et `title` avec le nom complet. `e2e/refs.spec.ts` : `toHaveText` exact « develop » et « spike/gix ». Le rouge est constaté par la contre-épreuve. |
| explorer-l-historique CA-51 | couvert | `laneBranch.test.ts`, `CommitGraph.test.ts` et `RefLabel.test.ts` : texte sans « origin/ » et icônes distante, locale, ou les deux. `e2e/refs-column.spec.ts` : rappel d'une locale seule (texte exact, une seule icône ordinateur, en premier). Mesuré sur les captures : contour 25 %, couleur `muted`, `box-shadow: none` en sombre. |

Les tests listés sans rouge probant prouvent tous leur critère. Les tests unitaires de texte échouent sous la contre-épreuve, et les e2e utilisent des égalités exactes. Les assertions « count 0 » de `fetch.spec.ts` sur `later` et `again` sont faibles seules, mais les assertions « count 1 » du même test les complètent.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · distante seule `origin` (develop, spike/gix) · 1500×900 et 1280×720, clair et sombre | conforme : texte sans préfixe, nuage avant le nom, `title` complet, contour 50 %, `muted`, sans lueur | — |
| History · locale + distante (`main`, `feature/profiles`) · mêmes tailles | conforme : ordre des icônes inchangé | — |
| History · rappel au survol, locale seule · mêmes tailles | conforme : ordinateur avant le nom, contour 25 %, sans lueur | — |
| History · rappel au survol, courante + publiée · mêmes tailles | conforme : cible puis nuage avant le nom | — |
| History · rappel d'une distante seule | non capturé : aucune fixture ne le montre, couvert en unitaire | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `e2e/refs-column.spec.ts:271` | L'e2e du rappel ne couvre que la locale seule. Les cas « distante seule » et « locale + distante » ne le sont qu'en unitaire (`CommitGraph.test.ts`, `RefLabel.test.ts`), et ils passent. | Facultatif : ajouter un e2e si une fixture le permet. |

## Pour l'humain
RAS
