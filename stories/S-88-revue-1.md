# Revue S-88 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
- `pnpm test:js` (missingFields, ProfileSettings, RepoPicker, OperationBlocked) : 95/95
- `pnpm test:rs -p octogit-app propagate` : 10/10 ; test CA-21 : 1/1
- `pnpm e2e` profiles, propagation, operation-guard (CA-2, CA-21, CA-10) : 6/6
- Captures Playwright : 3 tailles, 4 apparences à 1500×900, conformes

Tests sans rouge constaté (missingFields, Rust CA-21, e2e CA-2, CA-21, CA-10) : jugés probants sur le code.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| configurer-les-profils CA-2 | couvert | `missingFields.test.ts`, `ProfileSettings.test.ts`, `e2e/profiles.spec.ts` |
| configurer-les-profils CA-3 | couvert | `ProfileSettings.test.ts`, `e2e/profiles.spec.ts:71` |
| configurer-les-profils CA-19 | couvert | `ProfileSettings.test.ts` (CA-19) |
| configurer-les-profils CA-21 | partiel | « Create profile réussi : aucun Toast » non exercé (problème 1) |
| changer-de-compte CA-10 | couvert | `RepoPicker.test.ts:219-311`, `e2e/operation-guard.spec.ts:202-259` |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src/lib/screens/ProfileSettings.test.ts:779-791` | Le test « aucun Toast » n'exerce pas Create profile : il rend un profil existant et ne clique que sur Save. | Ajouter une création réussie (aucun profil, quatre champs remplis, clic sur Create profile, `onsave` appelé, `toastState.items` vide). |
| 2 | mineur | `src/lib/components/RepoPicker.svelte:112,137` | Avec `placement="below"`, l'infobulle de la liste couvre « Open folder… » ; celle du sélecteur couvre la première ligne de dépôts. | Placer les infobulles pour ne pas couvrir une entrée active. |
| 3 | mineur | `src/lib/screens/ProfileSettings.svelte:206-211` | Erreur d'une ligne : « Details » répète la fin du texte du Toast. | Acceptable selon CA-21 ; ne garder que la sortie brute quand elle existe. |
| 4 | mineur | `src/lib/components/RepoPicker.svelte:145` | Liste filtrée vide pendant une opération : le groupe vide reste un arrêt de focus avec infobulle. | `tabindex="0"` seulement si `shown.length > 0`. |
| 5 | mineur | `src/lib/components/ProfileForm.svelte:133` | « Fichier existant » reconnu par `/already exists/` sur le texte de l'erreur, fragile. | Erreur typée ou constante partagée et testée. |

## Pour l'humain
- à décider : Save reste désactivé sans infobulle pour un profil sans modification et pour une règle de rattachement au motif vide (principe 7 de `ux.md`, aucun texte donné par la spec). Faut-il un texte (« No changes to save. », « Rule pattern is required. ») ?
