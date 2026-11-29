# Revue S-79 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm test:js src/lib/components/ThemeSwitch.test.ts` | ✅ 10/10 |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| choisir-l-apparence CA-1, CA-2, CA-19, CA-20, CA-21 | couvert | Inchangé depuis le passage 1. Ce passage ne touche que le `top` de `.tooltip`. |
| explorer-l-historique CA-17 | couvert | Inchangé depuis le passage 1. |
| À confirmer 1 (décision 1b) | couvert | Inchangé depuis le passage 1. |

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 (mineur) | levé | `ThemeSwitch.svelte`, `.tooltip` : `top: calc(100% + 2px)`, retire les 2 px de recouvrement. Lu dans le code, non remesuré en navigateur. |
| 2 (mineur) | non traité | Choix voulu, cibles de 24×24 px. `ux.md` n'impose pas de taille minimale. |

## Problèmes
Aucun.

## Pour l'humain
- **pour information** : cibles des icônes de `ThemeSwitch` à 24×24 px, laissées telles quelles (mineur 2 du passage 1, non traité volontairement).
