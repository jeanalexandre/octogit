# Revue S-118 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm e2e e2e/fetch.spec.ts e2e/refs.spec.ts e2e/refs-column.spec.ts e2e/contrast.spec.ts` | ✅ 116 passés, 1 worker |
| Captures Playwright jetables (`refs` et `recall`, 4 combinaisons thème/palette/Halo, 1500×900 et 1280×720) | ✅ captures prises et ouvertes. Le serveur lancé par le script est arrêté dans le `finally`. |

Le diff de la story est dans l'arbre, non commité. `git diff f17f0de` montre aussi `crates/git/src/stage.rs`, `docs/local-setup.md` et `src/release.test.ts`. Ils viennent des commits 67b4543 et e66448d, déjà faits à part comme l'humain l'a décidé. Ils ne font pas partie de la story.

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-3 | couvert | `e2e/fetch.spec.ts:34` : `origin/fresh` en variante `remote` avec `border-top-style` `solid`. Sans le changement de `RefLabel.svelte`, la bordure serait `dashed` et le test échouerait. Il vérifie bien le contour. |
| explorer-l-historique CA-8 | couvert | `e2e/refs.spec.ts`, nouveau test sur la distante seule : les 4 côtés `solid`, contour égal à `color-mix(lane 50%)` mesuré par une sonde, fond transparent, nom égal à `--muted`, `box-shadow` `none` en sombre Halo coché. L'ancien CSS (pointillés, fond à 14 %, texte `--ink`) échouerait sur chacune de ces assertions. Le contraste 4,5:1 est tenu dans les 8 combinaisons par `e2e/contrast.spec.ts:122-123`, qui reste vert. Les variantes pleine, anneau, tag et stash sont inchangées (`refs.spec.ts:166-175`). |
| explorer-l-historique CA-51 | couvert | `e2e/refs-column.spec.ts:~282-296` : contour égal à `color-mix(lane 25%)` (l'ancien 50 % échouerait), fond transparent, nom en `muted`, `box-shadow` `none` en sombre Halo coché. Le contraste du rappel est vérifié par `e2e/contrast.spec.ts:224`. Le même test couvre aussi le survol, le focus, le double-clic, le clic droit et la disparition. |

Les trois tests sans rouge constaté chez `dev` prouvent bien leur critère. Chacun contient au moins une assertion que l'ancien CSS ne tient pas. L'assertion `box-shadow: none` seule passerait aussi sans la story, mais elle ne porte pas le test à elle seule.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · distante seule · sombre Neon, Halo coché · 1500×900 | conforme : contour plein discret, sans fond, sans pointillés, sans lueur, nom grisé, icône nuage | — |
| History · distante seule · sombre Kraken, Halo décoché · 1500×900 et 1280×720 | conforme | — |
| History · distante seule · clair Neon et Kraken · 1500×900 et 1280×720 | conforme (clair Kraken 1280×720 ouvert) | — |
| History · rappel au survol · sombre Neon, Halo coché · 1500×900 | conforme : contour plus faible que la distante, sans lueur, nom grisé | — |
| History · rappel au survol · autres thèmes et palettes · 1280×720 | conforme (captures prises, aucun débordement) | — |
| History · flottante au survol et « +n » | non capturés : même `RefLabel`, même classe, aucun CSS propre dans `CommitGraph.svelte`. « +n » est visible sur `main +1`. | — |
| History · rappel au focus clavier | non capturé. Le test e2e du focus passe. | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/lib/components/RefLabel.svelte:333` | Le commentaire du stash dit « ni les pointillés de la distante », mais la distante n'a plus de pointillés. | Reformuler, par exemple « contour plein et discret, distinct du trait marqué du tag ». |

## Pour l'humain
- RAS
