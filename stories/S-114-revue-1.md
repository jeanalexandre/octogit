# Revue S-114 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir … test:rs -p octogit-update` | ✅ 14 tests |
| `pnpm --dir … test:rs -p octogit-platform distribuer_ca_11` | ✅ 2 tests |
| `pnpm --dir … test:js src/lib/components/UpdateBanner.test.ts src/App.update.test.ts` | ✅ 9 tests |
| `pnpm --dir … e2e e2e/update-banner.spec.ts` | ✅ 9 tests |
| `cargo tree -p octogit-update` et `cargo tree -i aws-lc-sys` (arbre des dépendances, hors ligne) | ✅ seuls `reqwest` et `semver` sont ajoutés en direct ; `quinn` figure dans le lock mais n'est pas compilé ; `aws-lc-sys` (bibliothèque C) arrive par `rustls` |
| Preuve hors dépôt `node …/scratchpad/url-proof.mjs` (règle de `open_release_page_in` comparée à la normalisation URL d'un navigateur) | ❌ deux adresses hors de `/jeanalexandre/octogit/releases/` sont acceptées (problème 2) |
| Captures `node …/scratchpad/captures.mjs` (`pnpm dev:web` démarré puis arrêté par le script, serveur de releases d'exemple) | ❌ `Welcome` déborde de 36 px avec le bandeau (problème 3) ; le reste est conforme |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-4 (partie bandeau) | couvert | `crates/update/tests/update.rs:62`, `:77` ; `src/App.update.test.ts:86` ; `e2e/update-banner.spec.ts:103` (History, 2 tailles), `:142` (Welcome) |
| distribuer-et-mettre-a-jour CA-5 | couvert | `crates/update/tests/update.rs:68` (une seule requête, GET de la liste) ; `e2e/update-banner.spec.ts:129-138` (requêtes, dossier de données) ; `src/lib/components/UpdateBanner.test.ts:29` |
| distribuer-et-mettre-a-jour CA-6 | couvert | `crates/update/tests/update.rs:87`, `:97`, `:108`, `:147` ; `e2e/update-banner.spec.ts:151` |
| distribuer-et-mettre-a-jour CA-7 | couvert | `src/lib/components/UpdateBanner.test.ts:29` ; `e2e/update-banner.spec.ts:120-127` |
| distribuer-et-mettre-a-jour CA-10 | couvert | `src/App.update.test.ts:94` ; `e2e/update-banner.spec.ts:169` (minuterie de Rust par le flux SSE du pont) |
| distribuer-et-mettre-a-jour CA-11 | couvert | `src/App.update.test.ts:128`, `:140` ; `e2e/update-banner.spec.ts:210` (journal du faux ouvreur, fermé pendant plus de 3 vérifications, revient au rechargement) ; `crates/platform/src/lib.rs:1176` (mais voir problème 2) |
| distribuer-et-mettre-a-jour CA-13 | couvert | `crates/update/tests/update.rs:163`, `:173`, `:179`, `:185` ; `src/App.update.test.ts:103`, `:116` ; `e2e/update-banner.spec.ts:182` |
| distribuer-et-mettre-a-jour CA-15 (partie application) | couvert | `crates/update/tests/update.rs:118`, `:129`, `:138` ; `e2e/update-banner.spec.ts:235` |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| History · disponible · 1500×900 | conforme | — |
| History · disponible · 1280×720 | conforme | — |
| Welcome · disponible · 1500×900 | écart | 3 |
| Welcome · disponible · 1280×720 | écart | 3 |
| History · fermée (absente, `--banner-h` retiré) · 1500×900 | conforme | — |
| History · fermée · 1280×720 | conforme | — |
| History · avec `OperationBanner` (empilés, `OperationBanner` au-dessus, 40 + 36 px, `--banner-h` = 76px) · 1500×900 | conforme | — |
| History · avec `OperationBanner` · 1280×720 | conforme | — |
| Welcome · version égale, pré-version seule, hors ligne : rien, aucune alerte · 1500×900 | conforme | — |
| Welcome · version égale, pré-version seule, hors ligne · 1280×720 | conforme | — |
| Ton et accessibilité (anglais, texte 12 px, focus visible `--focus` au clavier, × nommé « Dismiss », icônes Lucide 16 px trait 1,8) | conforme | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | `src-tauri/examples/octogit-bridge.rs:528` (`check_update`) et `:462-464` (`watch_updates`) ; `crates/update/src/lib.rs:81-87` | Sans `?releases_url=`, aucun en-tête n'est envoyé (`src/web-bridge.ts`, `vite.config.ts:103`). Le pont appelle alors `octogit_update::check`, qui retombe sur `DEFAULT_RELEASES_URL`, la vraie API GitHub. C'est le cas de tous les autres e2e de la suite et de `pnpm dev:web`, à chaque chargement de page et à chaque tic de la minuterie. La version simulée vaut `0.0.0` par défaut : dès qu'une release stable sera publiée, le bandeau apparaîtra dans tous ces e2e et décalera de 36 px les tests de géométrie. La fiche interdit tout appel réel à GitHub dans les tests (« Conventions »). | Dans le pont de test seulement : si `OCTOGIT_RELEASES_URL` est absente ou vide, `check_update` rend `null` et `watch_updates` ne vérifie rien, sans aucun accès réseau. L'application livrée garde son défaut. Un test doit le prouver, par exemple un e2e sans `releases_url` qui vérifie l'absence de bandeau et aucune requête vers un serveur témoin, ou un test du pont. |
| 2 | bloquant (sécurité : liste d'adresses permises contournée) | `crates/platform/src/lib.rs:431-441` | La règle ne refuse que les segments `..` et `.` littéraux. Deux formes passent quand même : `…/releases/%2e%2e/%2e%2e/evil/repo`, que le navigateur normalise en `https://github.com/jeanalexandre/evil/repo`, et `…/releases/..\..\..\evil\repo`, normalisé en `https://github.com/evil/repo`. Preuve hors dépôt (`url-proof.mjs`). La fiche exige d'« n'ouvrir qu'une adresse `https://github.com/jeanalexandre/octogit/releases/…` (refuser toute autre) ». | N'accepter après le préfixe que des caractères sûrs : ASCII alphanumérique et `-._+/`. Refuser donc `%`, `\`, `?`, `#`, `@`, ainsi que tout segment vide, `.` ou `..`. Ajouter ces deux adresses (et `%2E%2E`) à la liste des refusées de `distribuer_ca_11_only_a_release_page_of_octogit_is_opened` (`crates/platform/src/lib.rs:1176`). |
| 3 | bloquant | `src/lib/screens/Welcome.svelte:249` | Bandeau affiché, `body` reçoit `padding-top: var(--banner-h)` (`src/App.svelte:2985`), mais `Welcome` garde `min-height: 100vh`. La page dépasse alors de la fenêtre : `scrollHeight` 936 pour 900, et 756 pour 720. Elle défile de la hauteur du bandeau aux deux tailles. La fiche demande de monter le bandeau « sans bouger la mise en page », et rien ne doit déborder aux tailles listées. | `min-height: calc(100vh - var(--banner-h, 0px))`, comme `ProfileSettings`. Ajouter au test e2e de `Welcome` (`e2e/update-banner.spec.ts:142`) un contrôle `document.documentElement.scrollHeight === innerHeight` avec bandeau affiché. |
| 4 | mineur | `src/App.svelte` (`operationBannerOffset`, vers la ligne 698) | Le décalage suit `merging`, alors qu'`OperationBanner` ne s'affiche que si `merging && operation !== null`. Pendant ce court intervalle, `UpdateBanner` descend de 40 px au-dessus d'un vide. | Calculer le décalage avec la même condition que le rendu d'`OperationBanner`. |

## Pour l'humain
- **à décider** : `ux.md` place `UpdateBanner` « sous la `Toolbar`, au même endroit que `OperationBanner` ». Or `OperationBanner` s'affiche en haut de la fenêtre, au-dessus de la `Toolbar` : c'est le code existant, et la maquette de `History` montre la même chose. La maquette de `ConflictResolver` le met au contraire sous la `Toolbar`. Le bandeau suit donc `OperationBanner`, en haut de la fenêtre au-dessus de la `Toolbar`, seule façon de les empiler. Faut-il corriger `ux.md` (« au-dessus de la `Toolbar` ») ou déplacer les deux bandeaux ?
- **à décider** : une release retirée ou repassée en pré-version pendant la session laisse le bandeau affiché jusqu'au lancement suivant. La minuterie n'émet que lorsqu'elle trouve une version, jamais « plus rien ». Le bandeau renvoie alors vers une page disparue. La fiche dit « rien à faire de plus » pour CA-15, mais la fiche S-115 attend « release retirée à la vérification suivante : plus de changelog de cette version ». Il faut trancher avant S-115.
- **pour information** : aucun test automatique n'exerce la vraie commande Tauri `check_update` : client HTTP bloquant dans `spawn_blocking`, plus la minuterie de l'application. Les e2e passent par le pont de test. À vérifier à la main dans `pnpm tauri dev` ou l'application livrée : le bandeau apparaît au lancement face à la vraie API, et `Open release page` ouvre le navigateur.
- **pour information** : le TLS retenu (`reqwest` 0.13, fonction `rustls`) compile la bibliothèque C `aws-lc` au build. Elle ne compile que sur macOS pour l'instant. Le premier build Windows x64 et Ubuntu du workflow de release dira si les runners ont l'outillage nécessaire.
- **pour information** : la fiche S-115 a été modifiée dans l'arbre de travail pendant cette revue (décisions S-115.1 et suivantes). Ce n'est ni le fait du reviewer ni celui de `dev` sur S-114. Ne pas l'imputer à cette story lors du contrôle de `git status`.
