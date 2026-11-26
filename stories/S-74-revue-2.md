# Revue S-74 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 8 tests passent. Le test sur `.wip-link-gap` n'exige qu'une largeur supérieure à 2 (`wip-node.spec.ts:66`), donc le passage de 6 à 4 le laisse vert. |
| Captures Playwright jetables, hors dépôt (`wip-crossing`, 1500×900 à l'échelle 3, thèmes sombre et clair, WIP sélectionné puis lignes « Work b » et « Work a » sélectionnées) | ✅ ouvertes. L'application a démarré par le script. `pgrep` ne trouve plus aucun processus vite ni pont. |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-39 | couvert | Inchangé depuis le passage 1. Seule la largeur du contour `path.wip-link-gap` change (`CommitGraph.svelte:814-818`). Le test e2e passe. |
| explorer-l-historique CA-40 | couvert | Inchangé depuis le passage 1. |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · WIP + trait, lane croisée · 1500×900 sombre | conforme : trait pointillé qui passe devant, lane orange interrompue | — |
| History · WIP + trait, ligne sélectionnée (WIP, Work b, Work a) · 1500×900 sombre | conforme : le cadre va de la colonne Graph à la dernière colonne, le trait reste devant | — |
| History · WIP + trait · 1500×900 clair | conforme | — |

## Suivi de la revue précédente
Aucun bloquant au passage 1. Le mineur 1 est traité ci-dessous.

| # précédent | Statut | Preuve |
|---|---|---|
| 1 (mineur) | traité en partie, acceptable | Voir le problème 1. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/CommitGraph.svelte:814-818` (`stroke-width: 4`) | La bande de la couleur du fond est maintenant étroite. À l'échelle 3 en thème sombre, on la devine encore comme un halo plus sombre le long du trait. Elle se voit le mieux sur le halo bleu de la lane de `main` et sur la ligne sélectionnée. À l'échelle 1 elle passe presque inaperçue. Ni `ux.md` ni la maquette n'imposent un rendu précis. | Aucun correctif exigé. Cela suffit à interrompre la lane croisée, qui est l'objet de CA-39. |

## Pour l'humain
RAS
