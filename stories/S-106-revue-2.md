**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `git diff 0243ecd -- README.md` | ✅ saut de ligne rétabli (README:85). |
| `git grep "Discard changes"` hors fiches, specs et `ux*` | ✅ il ne reste que le formulaire de profil (`ProfileSettings.svelte`, `profiles.spec.ts`, README:145), hors périmètre. |
| `git grep "Discard this file"` dans `stage.rs`, `tests/stage.rs`, `fixtures/stage.sh` | ✅ alignés. |

Le passage 2 ne change que des commentaires et de la doc : tests non relancés, preuves du passage 1 inchangées.

## Critères d'acceptation
CA-25, CA-26, CA-39, CA-42 : couverts (preuves du passage 1, inchangées).

## Interface
Inchangée : aucun écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur, levé | `README.md:85` | Saut de ligne rétabli. | Rien. |
| 2 | mineur, levé | `stage.rs:1`, `tests/stage.rs:1`, `fixtures/stage.sh:2`, `README.md:132` | Libellés alignés. | Rien. |

Remarque sans blocage : coquille à `crates/git/src/stage.rs:1`, « Discard this file :écritures », sans espace après les deux-points.

## Pour l'humain
RAS.
