# Revue S-113 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/conservation-releases.test.ts` | ✅ 23/23 |
| Mutation hors dépôt : tri lexicographique des tags au lieu du semver, sur le scénario du test « ordre par numéro » | ✅ discriminant. L'original rend `["v1.6.0","v1.7.0"]`, le mutant `["v1.10.0","v1.6.0"]`. |
| `git status --porcelain` avant et après la revue | ✅ inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-8 | couvert | Calcul des 4 gardées : `src/conservation-releases.test.ts:51-57`, `:69-76`, `:78-89`, `:105-141`. Ordre semver : `:59-67`, prouvé par la mutation. Déclenchement à la promotion : `.github/workflows/conservation.yml:9-10` (`published`, `released`), garde `:22`, sérialisation `:15-17`, testés par `:147-166`. Seuls des assets sont supprimés : `:181-187`. `release.yml` intact : `:189-192`. |
| distribuer-et-mettre-a-jour CA-15 (portée : décompte sans la release retirée, procédure de retrait) | couvert | Décompte : `src/conservation-releases.test.ts:91-103`. Procédure de retrait : README, « Retirer une version défectueuse », testée par `:198-206`. |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | levé | `conservation.yml:10` déclare `types: [published, released]`, garde `if` conservée (`:22`), `concurrency` (`group: conservation`, `cancel-in-progress: false`) en `:15-17`. Tests `:147-157` et `:164-166`. README à jour. |
| 2 | levé | `src/conservation-releases.test.ts:59-67` place `v1.10.0` parmi les précédentes (promue `v1.11.0`) ; la mutation fait échouer le test. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun problème. Diff dans le périmètre, aucune dépendance ajoutée, `release.yml` intact, aucune action tierce. `.nvmrc`, appelé par `actions/setup-node`, est suivi par Git. Documentation de la fiche à jour. | — |

## Pour l'humain
RAS
