**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| Tests | non relancés : le passage 2 ne change que des commentaires et un rebranchement de filtre, vérifiés verts par `dev` |
| `git diff 21b39a6` sur `toasts.svelte.ts` et `ToastLayer.svelte` | lu en entier |
| `git status` | aucun fichier hors story |

## Critères d'acceptation
Pas de changement de comportement depuis le passage 1. Tous les critères restent couverts comme au verdict 1 : suivre-les-resultats CA-4, CA-18, CA-19 ; choisir-l-apparence CA-20, CA-22, CA-23 ; synchroniser CA-29.

## Interface
Inchangée depuis le passage 1 : conforme.

## Problèmes
| # | Gravité | Où | Constat |
|---|---|---|---|
| 1 | mineur, levé | `toasts.svelte.ts`, `ToastLayer.svelte` | Commentaires au vocabulaire succès, neutre, refus ou erreur, hors ligne. |
| 2 | mineur, levé | `README.md:110` | Déjà correct. |
| 3 | mineur, non traité | `notes-production.md:25` | Ligne vide requise par Prettier, tranchée d'office. |

Remarque non bloquante : `ToastLayer.svelte` utilise `isTransient` pour séparer les listes ; la liste `errors` contient aussi les `offline`, `simples` aussi `neutral` et `success`. Comportement correct, simple question de noms de variables.

## Pour l'humain
RAS
