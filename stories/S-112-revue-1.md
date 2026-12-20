# Revue S-112 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm test:js src/lib/components/AboutDialog.test.ts src/App.about.test.ts` | ✅ 4 tests passent |
| `pnpm e2e e2e/about.spec.ts` | ✅ 3 tests passent |
| Captures Playwright jetables (Welcome, 1500×900 et 1280×720) | ✅ le script a démarré puis arrêté `pnpm dev:web` ; aucun processus ne reste |

Test Rust `is_about_menu_id` non relancé ; menu natif non vérifié (voir « Pour l'humain »).

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| distribuer-et-mettre-a-jour CA-14 | couvert | `AboutDialog.test.ts` (version « 1.2.0 », nom, icône, focus sur Close, Close et Échap), `e2e/about.spec.ts` (1.2.0 depuis History aux deux tailles, Échap), test Rust de l'identifiant |

Tests sans rouge constaté, jugés probants : `src/App.about.test.ts` (History) et les 3 tests de `e2e/about.spec.ts` (la version par défaut du pont est `0.0.0`, donc « 1.2.0 » prouve la lecture de `?app_version` et l'appel de `getVersion`).

## Interface
AboutDialog ouvert depuis Welcome et History, 1500×900 et 1280×720 : conforme. Icône chargée (naturalWidth 512), nom, « 1.2.0 » en mono, Close avec focus visible, dialogue centré sans décalage, rien ne déborde, anglais, Tab piégé sur le bouton, Échap ferme, `aria-modal` et `aria-labelledby`, aucune couleur brute.

## Problèmes
Aucun.

Périmètre : aucune dépendance ajoutée, `package.json`, `tauri.conf.json` et `Cargo.toml` intacts. `bindings.ts` ne reçoit que `aboutRequested`. README et en-tête de `web-bridge.ts` à jour. Désabonnement géré (cas `stale` compris).

## Pour l'humain
- **à décider** : le menu natif n'est pas couvert par les tests. À vérifier à la main dans `pnpm tauri dev` sur macOS : entrée « About Octogit » dans le menu Octogit, Cmd+C, Cmd+V, Cmd+A toujours actifs dans un champ. Windows et Linux : Help › About Octogit avec la pré-version de S-111.
- **pour information** : sous Windows et Linux, `install_app_menu` remplace le menu par défaut par un menu « Help » seul (ce que demande la fiche).
