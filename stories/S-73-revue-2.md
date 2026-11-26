**Validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js src/lib/screens/History.test.ts` | ✅ 113 tests |
| Contre-épreuve sur une copie hors dépôt, avec `, [data-flyout]` retiré de `OVERLAYS` (`History.svelte:472`) | ❌ le nouveau test échoue, les 112 autres passent |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| explorer-l-historique CA-36 | couvert | Inchangé depuis la revue 1. |
| explorer-l-historique CA-37 | couvert | Inchangé depuis la revue 1. |
| explorer-l-historique CA-38 | couvert | `History.test.ts:1728-1742` couvre le volet flottant : panneau replié, clic sur un bouton de section, volet `[data-flyout]` ouvert, ↓ et ↑ avec le focus dans le volet, puis ↓ sur `body`. Sélection restée sur WIP, volet toujours ouvert. Sans la clause `[data-flyout]`, le test échoue. |

## Interface
Inchangée depuis la revue 1 : seul l'attribut `data-flyout` s'ajoute dans `BranchSidebar.svelte:444`, sans effet visuel.

## Problèmes
Aucun. Le bloquant 1 de la revue 1 est levé.

## Pour l'humain
- **pour information** : le test de dialogue de CA-38 utilise toujours un `div role="dialog"` fabriqué. Aucun vrai dialogue de l'application n'est testé avec les flèches. Point déjà signalé en revue 1.
