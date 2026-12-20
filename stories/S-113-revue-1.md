# Revue S-113 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/conservation-releases.test.ts` | ✅ 22/22 |
| Mutation hors dépôt : tri lexicographique au lieu du semver dans une copie de `scripts/conservation-releases.mjs` | ❌ le scénario du test « ordre par numéro » rend `['v1.6.0']` avec le script d'origine et avec le mutant. Avec `v1.10.0` parmi les précédentes (promue `v1.11.0`), l'original rend `['v1.6.0','v1.7.0']` et le mutant `['v1.10.0','v1.6.0']`. |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-8 | partiel | Le calcul des 4 gardées tient (`src/conservation-releases.test.ts:51-57`, `:68-75`, `:77-88`, `:109-140`). Mais le workflow ne se lance pas à la promotion (problème 1). Aucun test ne prouve l'ordre semver (problème 2). |
| distribuer-et-mettre-a-jour CA-15 (portée : décompte sans la release retirée, procédure de retrait) | couvert | `src/conservation-releases.test.ts:90-102` ; README:230 et suivantes, testé par `src/conservation-releases.test.ts:187-195` |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `.github/workflows/conservation.yml:7-8` | Le seul déclencheur est `types: [published]`. `release.yml:133-137` crée la release directement en pré-version, sans brouillon (`gh release create … --prerelease`). Elle est donc publiée dès sa création, avec `GITHUB_TOKEN`, ce qui ne lance aucun workflow. Selon la doc GitHub des événements `release` : `published` = « a release, pre-release, or draft release was published », `released` = « a release was published, or a pre-release was changed to a release ». Quand l'humain décoche « Set as a pre-release », GitHub émet `released` et `edited`, pas `published`. Le workflow ne tourne donc jamais dans la procédure choisie (S-111.1 a), et CA-8 n'est pas tenu. La fiche prévoit ce cas (Contexte technique, « Second workflow »). | Ajouter `released` aux `types` et garder la garde `if` sur `prerelease` et `draft`. Une release publiée directement en stable émet `published` et `released` : ajouter `concurrency: { group: conservation, cancel-in-progress: false }` pour que les deux runs ne suppriment pas en parallèle (sinon le second échoue sur un DELETE en 404). Mettre à jour le test `src/conservation-releases.test.ts:147`. Il doit exiger `released` et refuser tout autre type que `published` et `released`. Corriger aussi README:228 (« événement `release` de type `published` »). |
| 2 | bloquant | `src/conservation-releases.test.ts:59-66` | Le test « ordre par numéro » ne prouve pas l'ordre semver. `v1.10.0` y est la release promue, et la promue est exclue du tri (`scripts/conservation-releases.mjs:38-40`). Les précédentes (`1.6` à `1.9`) se rangent pareil en ordre lexicographique. La mutation l'a montré : le test passe avec un tri de chaînes. Les autres tests n'utilisent que des numéros à un chiffre, donc aucun test de la suite ne tombe avec ce mutant. Ce test a été écrit sans rouge constaté. | Placer `v1.10.0` parmi les précédentes : par exemple `v1.6.0` à `v1.11.0` avec la promue `v1.11.0`. Attendre `['v1.6.0','v1.7.0']` et vérifier que `v1.10.0` n'est pas rendue. |

## Pour l'humain
- **à décider** : quand `released` sera ajouté à côté de `published` (décision S-113.2), une release publiée directement en stable déclenchera deux runs. La correction demandée les fait passer l'un après l'autre. L'autre voie est de ne garder que `released`, qui couvre aussi la publication directe d'une release stable. Ce choix revient à toi, puisqu'il touche ta décision.
- **pour information** : pour un événement `release`, GitHub lit le workflow dans le commit du tag de la release. Si une pré-version est taguée avant que S-113 soit commitée, sa promotion ne lancera pas la purge. Il faudra purger à la main, ou attendre la promotion suivante.
