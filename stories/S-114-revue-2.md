# Revue S-114 : passage 2

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-platform distribuer_ca_11` | ✅ 2 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-update` | ✅ 14 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/lib/components/UpdateBanner.test.ts src/App.update.test.ts` | ✅ 9 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/update-banner.spec.ts` | ✅ 11 tests |
| Captures `node /private/tmp/claude-501/s/861083474370/scratchpad/captures.mjs` (`pnpm dev:web` démarré puis arrêté par le script, serveur de releases d'exemple, mesures `scrollHeight` et `--banner-h`) | ✅ aucun défilement ni débordement aux 2 tailles ; aucun serveur resté actif (`pgrep`) ; `git status` inchangé |
| Lecture du test « sans releases_url » (`e2e/update-banner.spec.ts:159-169`) | ❌ il ne prouve pas son critère (problème 1) |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-4 (partie bandeau) | couvert | `crates/update/tests/update.rs` ; `src/App.update.test.ts` ; `e2e/update-banner.spec.ts:103` (History, 2 tailles), `:143` (Welcome, 2 tailles, sans défilement), `:280` (empilement) |
| distribuer-et-mettre-a-jour CA-5 | couvert | `crates/update/tests/update.rs` (une seule requête GET) ; `e2e/update-banner.spec.ts:129-138` |
| distribuer-et-mettre-a-jour CA-6 | couvert | `crates/update/tests/update.rs` ; `e2e/update-banner.spec.ts:171` |
| distribuer-et-mettre-a-jour CA-7 | couvert | `src/lib/components/UpdateBanner.test.ts` ; `e2e/update-banner.spec.ts:120-127` |
| distribuer-et-mettre-a-jour CA-10 | couvert | `src/App.update.test.ts` ; `e2e/update-banner.spec.ts:189` |
| distribuer-et-mettre-a-jour CA-11 | couvert | `e2e/update-banner.spec.ts:230` ; `crates/platform/src/lib.rs:1181` (liste des adresses refusées, dont `%2e%2e`, `%2E%2E`, `\`, `?`, `#`, `@`, segment vide) |
| distribuer-et-mettre-a-jour CA-13 | couvert | `crates/update/tests/update.rs` ; `src/App.update.test.ts` ; `e2e/update-banner.spec.ts:202` |
| distribuer-et-mettre-a-jour CA-15 (partie application) | couvert | `crates/update/tests/update.rs` ; `e2e/update-banner.spec.ts:255` |

## Interface
Tous les écrans, états et tailles listés : conformes (Welcome 900=900 et 720=720 sans défilement ; empilement avec `OperationBanner` écart 0 px ; focus visible ; × nommé « Dismiss »).

## Suivi de la revue précédente
| # précédent | Statut | Preuve |
|---|---|---|
| 1 | maintenu | La correction du code est juste. `releases_url_set()` (`src-tauri/examples/octogit-bridge.rs`) bloque `check_update` et `watch_updates` sans `OCTOGIT_RELEASES_URL`. Mais le test qui doit le prouver ne prouve rien (problème 1). |
| 2 | levé | `crates/platform/src/lib.rs:434-447` : seuls l'ASCII alphanumérique et `-._+/` passent après le préfixe ; segments vides, `.` et `..` refusés ; test avec les contournements du passage 1, plus `%2E%2E`, `?`, `#`, `@`, `//`, `octogit-evil`. |
| 3 | levé | `src/lib/screens/Welcome.svelte:249` : `min-height: calc(100vh - var(--banner-h, 0px))` ; e2e `:151-155` compare `scrollHeight` et `innerHeight` ; captures confirment. |
| 4 (mineur) | levé | `src/App.svelte` : `operationBannerOffset` suit `merging && operation !== null`. |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant (test qui ne prouve pas son critère ; bloquant 1 du passage 1 maintenu) | `e2e/update-banner.spec.ts:159-169` | Le test passe `releases_url: ""`. L'adresse du serveur témoin n'atteint donc jamais le pont, quelle que soit la version du code : `expect(witness.requests).toEqual([])` est vrai d'avance. Sans la garde `releases_url_set()`, le pont appellerait la vraie API GitHub, que ce témoin ne voit pas. L'absence de bandeau dépend alors de l'état de GitHub : aucune release ≥ 1.2.0 publiée, ou réseau coupé par le sandbox. Le test passerait aussi avec la garde retirée. | Un test qui échoue si la garde est retirée. Exemple : lancer le binaire `octogit-bridge check_update` (et `watch_updates`) sans `OCTOGIT_RELEASES_URL`, avec `HTTPS_PROXY` et `HTTP_PROXY` pointés vers le serveur témoin, puis vérifier `null` et zéro connexion reçue. Sans la garde, `reqwest` passerait par ce proxy et le témoin compterait un `CONNECT api.github.com:443`. Le rouge est à constater en retirant la garde. Toute autre forme convient si elle donne au témoin un moyen réel d'être contacté. |

## Pour l'humain
- **pour information** : les tests e2e de géométrie lancés sans `releases_url` sont désormais à l'abri d'une release publiée, car le pont ne vérifie plus rien sans cette adresse. Cette protection ne sera garantie par un test qu'une fois le problème 1 corrigé.
