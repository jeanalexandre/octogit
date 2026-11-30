**Verdict**

**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/CloneDialog.test.ts` | ✅ 28/28 |
| `pnpm test:rs -p octogit-git demarrer_un_depot_ca_14` | ✅ 3 passent, dont `..._destination_is_non_empty_only_for_an_existing_folder_with_content` |
| `pnpm e2e e2e/clone.spec.ts` | ✅ 18/18 |
| Script de captures jetable (hors dépôt) | ✅ lancé, serveur arrêté ; images non lisibles (voir « Interface ») |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| demarrer-un-depot CA-8 | couvert | `CloneDialog.svelte:87-103` : ordre profil, URL, dossier, non vide, https. Vitest : infobulle au survol et au focus, ordre des raisons, clic sans effet, Tab atteint Clone, aucun texte ajouté. e2e : 1500×900 et 1280×720. |
| demarrer-un-depot CA-14 | couvert | Rust : vrai pour un dossier plein ; faux pour un dossier vide ou absent ; contenu intact ; rien créé. Vitest : message, chemin, infobulle, disparition. e2e : message avant clic, contenu identique, dossier absent, Clone actif. |
| demarrer-un-depot CA-17 | couvert | e2e : infobulle « Choose a profile. » au focus sans profil. Retour avec URL et dossier gardés : test préexistant. |
| demarrer-un-depot CA-18 | couvert | e2e : décoché, atténué, infobulle, clic sans effet, rien écrit, recoché actif. Hôte autre que github : message gardé et infobulle. |
| demarrer-un-depot CA-26 | couvert | e2e : après un clone réussi, aucun élément dans `Notifications` ni dans `[data-toast-live]` (sélecteurs présents dans `ToastLayer.svelte:57-65`). |

Tests sans rouge probant : aucun ne passerait si son critère n'était pas tenu.

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `CloneDialog` · chaque raison (5), « No profile yet », dossier non vide, https coché et décoché, Clone actif · 1280×720 et 1500×900 | conforme sur le contenu, les états et le ton ; disposition non vue (captures illisibles par Read) | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| — | — | — | Aucun | — |

## Pour l'humain
- **pour information** : captures non ouvertes. Un coup d'œil à la disposition (infobulle au-dessus de Clone, message « The folder is not empty. » sous le champ dossier) reste utile : débordement, chevauchement.
- **pour information** : le message « The folder is not empty. » s'affiche dès qu'un dossier non vide est saisi, même si le profil ou l'URL manque encore. La spec CA-14 le décrit avec profil et URL renseignés. La raison en infobulle respecte l'ordre de CA-8.
