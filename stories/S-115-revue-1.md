# Revue S-115 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js` sur `ChangelogDialog.test.ts`, `UpdateBanner.test.ts`, `App.update.test.ts` | ✅ 26 tests |
| `pnpm test:rs -p octogit-update` | ✅ 20 tests |
| `pnpm e2e` sur `e2e/update-changelog.spec.ts` et `e2e/update-banner.spec.ts` | ✅ 23 tests |
| Captures Playwright jetables hors dépôt (bandeau et dialogue, 1500×900 et 1280×720) | ✅ Ouvertes. Aucun processus laissé actif. `git status` identique à celui du départ. |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-4 (changelog) | couvert | Test Rust `distribuer_ca_12_every_stable_release…` : `body` sans retouche, à l'octet près. Test e2e « 1.3.0 seule » : Markdown rendu, HTML brut en texte. Test e2e du clic sur un lien : journal du faux ouvreur, adresse inchangée. |
| distribuer-et-mettre-a-jour CA-12 | couvert | Test Rust : ordre 1.3.0 puis 1.2.1, sans la version installée. Test e2e d'ordre : titres `h3` et position. Tests e2e de défilement : hauteur ≤ 240 px, `overflow-y: auto`, défilement par PageDown, deux tailles. |
| distribuer-et-mettre-a-jour CA-15 (changelog) | couvert | Test Rust « removed release has no entry » et test e2e « release retirée » : la version retirée disparaît à la vérification suivante. |

**Tests sans rouge probant.**
- Test « What's new » d'`UpdateBanner` : le bouton n'existait pas avant la story, `getByRole` échoue sans le code. Prouve son critère.
- 7 tests e2e : chacun asserte un résultat qui dépend du code de la story (bouton, dialogue, journal du faux ouvreur, ordre des titres, défilement, absence d'élément `script` ou `img`). Avec `html: true`, l'assertion `locator("script, img")` à 0 échouerait ; sans `preventDefault`, `page.url()` changerait.

Aucun n'est bloquant.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| UpdateBanner avec « What's new » · 1500×900 et 1280×720 | conforme : bouton entre le texte et `Open release page`, hauteur inchangée | — |
| ChangelogDialog · plusieurs versions · 1500×900 et 1280×720 | conforme | — |
| ChangelogDialog · défilement · 1500×900 et 1280×720 | conforme : zone à 240 px, défilement interne, focus visible | — |
| ChangelogDialog · une version · 1500×900 et 1280×720 | conforme (e2e « 1.3.0 seule ») | — |
| ChangelogDialog ouvert sur `History` et sur `Welcome` · 1500×900 et 1280×720 | conforme : bandeau, `Toolbar` et écran gardent leurs positions (e2e) | — |

La capture de Welcome à 1280 montre un fond vide, non élucidé. L'e2e à 1280 vérifie pourtant Welcome visible et rien qui bouge : non retenu comme écart.

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `src/markdown-it.d.ts:6-10` | Le fichier déclare `linkify` et `breaks`, non utilisés. Il déclare aussi `html?: boolean`, donc `html: true` passerait le typage. La fiche limite la déclaration aux appels utilisés. | Réduire `Options` à `html?: false`, ou à `{ html: false }`. |

## Pour l'humain
RAS
