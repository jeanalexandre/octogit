# Revue S-86 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js src/App.rebase.test.ts src/lib/screens/InteractiveRebase.test.ts` | ✅ 25 tests passent |

## Critères d'acceptation
Les critères CA-2, CA-3, CA-7, CA-11, CA-17 et CA-18 sont couverts. Le passage 1 les avait déjà jugés couverts, et le correctif du passage 2 ne les touche pas : seul le chemin « longueur illisible après rebase réussi » change.

## Suivi du verdict précédent
| # | Gravité | Constat | Statut |
|---|---|---|---|
| 1 | mineur | `readRangeLength` en échec après un rebase réussi était pris pour un refus | **levé** : `App.svelte:1658-1670` met la lecture dans un `try/catch` interne. En cas d'échec, `produced` retombe sur le nombre composé (pick, reword, edit). L'écran passe à « terminé » sans `Toast`. Preuve : `src/App.rebase.test.ts`, qui échouerait sur l'ancien code. |

## Problèmes
Aucun.

## Périmètre
Le correctif est limité à `App.svelte` et au nouveau test. Aucune dépendance, aucun contrat et aucun fichier généré n'a changé.

## Pour l'humain
RAS. Les deux points « pour information » du passage 1 (pas de captures, CA-17 par hook `pre-rebase`) sont déjà pris en compte.
