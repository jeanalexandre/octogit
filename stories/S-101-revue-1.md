# Revue S-101 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:rs -p octogit-git --lib explorer_l_historique_ca_` | ✅ 20 réussis (dont les 4 tests CA-39 et CA-54 de la story) |
| `pnpm test:rs -p octogit-git --lib performance_layout` | ✅ 1 réussi |
| `pnpm test:js src/lib/components/CommitGraph.test.ts src/lib/screens/History.test.ts` | ✅ 158 réussis |
| `pnpm e2e e2e/wip-node.spec.ts` | ✅ 14 réussis |
| Contre-épreuve hors dépôt : copie du crate `git` et 2 tests `proof_wip` | ❌ 2 échecs, qui prouvent le problème 1 |
| Captures Playwright jetables aux 3 tailles d'écran | ❌ écart sur un dépôt où la courante a un descendant au-dessus (problème 1), conforme ailleurs |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| explorer-l-historique CA-39 | partiel | Ces tests passent sur les fixtures : `crates/git/src/lib.rs:768`, `:784`, `:809` ; `CommitGraph.test.ts` « WIP lane » ; `History.test.ts` « mise en page avec la ligne WIP » ; `e2e/wip-node.spec.ts:56`, `:112`, `:169`. Le critère n'est pourtant pas tenu dès que le dernier commit de la courante a un descendant ou un merge au-dessus de lui : la courante change de lane, et la lane du WIP porte les nœuds d'une autre branche (problème 1). |
| explorer-l-historique CA-54 | couvert | `crates/git/src/lib.rs:815` ; `CommitGraph.test.ts` « CA-54 width does not move… » ; `e2e/wip-node.spec.ts:195`. Constaté à la capture : séparateur 84 avant et après l'apparition du WIP, 110 après le double-clic, lane C coupée puis visible. |
| Performance (`stack.md`) | couvert | `crates/git/src/lib.rs:830` passe en 0,01 s ; l'historique de ce test est linéaire (problème 2). |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · arbre propre, A / courante / B · 3 tailles | conforme | — |
| History · WIP apparu, sombre Neon + Halo · 3 tailles | conforme : nœud WIP sur la lane 2, trait pointillé droit, aucune lane ne bouge | — |
| History · WIP apparu, clair Kraken · 3 tailles | conforme | — |
| History · cas C (`wip-lane-taken`) · 3 tailles | conforme : C passe en lane 4, coupée avec le fondu, la lane 3 ne porte que le trait | — |
| History · double-clic sur le séparateur · 3 tailles | conforme : largeur recalculée avec la lane ajoutée | — |
| History · arbre redevenu propre · 3 tailles | conforme : chaque branche reprend sa lane | — |
| History · WIP sélectionné (cadre), sombre Kraken + Halo · 3 tailles | conforme | — |
| History · courante `feature/profiles` mergée dans `main` au-dessus (fixture `branches`), WIP · 3 tailles | écart : « Add profiles » passe de la lane 2 à la lane 3, coupée au bord avec le nœud WIP | 1 |
| History · courante `main` avec une branche `feature` partie de son dernier commit, WIP · 3 tailles | écart : tout le graphe se décale d'une lane à droite, la lane 1 reste vide, et le trait du WIP traverse les nœuds de `feature` | 1 |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `crates/git/src/graph.rs:108-121` et `:158` | Sur la ligne de HEAD, `waiting.first()` passe avant `head_lane`. Une branche au-dessus attend le dernier commit de la courante, soit par un descendant (branche partie de la courante, `origin/main` en avance), soit par le second parent d'un merge. Elle est écartée de la lane réservée par `free_lane(…, excluded)`. Mais HEAD la rejoint ensuite sur la lane de cette branche, au lieu de garder la lane réservée. Contre-épreuve sur `o2 → o1 → p1 → r`, HEAD = p1 : sans WIP, tout est en lane 0 ; avec WIP, tout passe en lane 1, r compris. La lane du WIP porte alors les nœuds o2 et o1. Sur `m(a1, p1)`, HEAD = p1, HEAD passe de la lane 1 à la lane 2. Les captures le confirment sur la fixture `branches` (le dépôt même de l'exemple de CA-39) et sur un dépôt dont la courante a une branche au-dessus. CA-39 est violé dans ces deux cas : la courante change de lane, et la lane réservée porte le nœud et le tronçon d'une autre branche. | Sur la ligne `until`, le commit de HEAD prend la lane réservée même quand d'autres lanes l'attendent : la lane réservée est libre à ce moment, puisqu'elle est exclue avant. Les lanes qui l'attendent le rejoignent par des arêtes `In` (coudes acceptés). Ajouter des tests Rust dans `crates/git/src/lib.rs` : (a) une branche dont un commit descend du dernier commit de la courante, au-dessus de lui ; (b) un merge au-dessus dont le second parent est ce commit. Pour chacun : lane de HEAD identique avec et sans WIP, et aucun nœud ni tronçon vertical dans la lane réservée au-dessus de HEAD. Couvrir un de ces cas en e2e dans `e2e/wip-node.spec.ts`, par une fixture ou une variante de `wip-lanes.sh`, notée dans le README. |
| 2 | mineur | `crates/git/src/lib.rs:830-831` | Le commentaire annonce « des branches courtes greffées sur la lane principale ». L'historique généré est pourtant linéaire, sur une seule lane, alors que le coût de `layout` croît avec le nombre de lanes. Le recalcul complet de `graph_view` (relecture des commits et des refs) n'est mesuré nulle part. | Générer réellement des branches (des lanes parallèles) dans le test de performance, ou corriger le commentaire. |

## Pour l'humain
- **pour information** : la mise en page avec le WIP est demandée par une commande à part après l'affichage. Quand un dépôt s'ouvre avec des changements, le graphe s'affiche donc d'abord sans lane réservée, puis les branches poussées (C) changent de lane une fraction de seconde plus tard. Ni la spec ni `ux.md` ne disent rien de l'ouverture avec un WIP déjà présent.
