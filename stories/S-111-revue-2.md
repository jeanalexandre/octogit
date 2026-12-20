# Revue S-111 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/release.test.ts src/livraison.test.ts` | ✅ 53/53 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/release.test.ts` (stabilité) | ✅ 34/34 |
| Contre-épreuve hors dépôt, 9 mutations de `release.yml` (m1 runner Linux 24.04, m2 `needs` sans `build-linux`, m3 `write-all` dans `publish`, m4 `--generate-notes`, m5 `contents: write` au workflow, m6 checkout sans `persist-credentials: false`, m7 `persist-credentials` déplacé, m8 `contents: write` sur `changelog`, m9 `--notes "x"`) | attendu ❌, obtenu ❌ pour les 9 (codes `runner-build-linux`, `publish-needs`, `permissions-publish`, `publish-notes`, `permissions-workflow`, `persist-credentials-build-windows`, `persist-credentials-build-macos`, `permissions-changelog`, `publish-notes`) |
| Contre-épreuve m10 : message « section absente » de `changelog-section.mjs` sans la version | attendu ❌, obtenu ❌ |
| `pnpm install --frozen-lockfile` (hors sandbox) | ✅ : `node_modules` partagé remis à l'état du lockfile après une copie de contre-épreuve |
| `git status --short` après la revue | inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| distribuer-et-mettre-a-jour CA-1 | couvert | `src/release.test.ts:30-175` (scripts, `CHANGELOG.md`), `:295-297` (règles de forme du workflow), `:299-394` (9 tests de mutation), `:396-445` (déclencheur, formats, `--prerelease`, ordre, actions `actions/*`) |
| distribuer-et-mettre-a-jour CA-2 | couvert (partie automatique) ; vérification manuelle à jouer | `src/livraison.test.ts:106-111` ; `README.md:225-230` |
| distribuer-et-mettre-a-jour CA-3 | vérification manuelle à jouer | `README.md:225-230` |

Tests transmis sans rouge probant : tous jugés probants (rouge constaté par la contre-épreuve du reviewer ; les tests de mutation vérifient que la mutation change le texte puis exigent un code précis ; assertion stderr vérifiée par m10).

## Suivi de la revue précédente
Problèmes 1 à 5 levés (preuves : `src/release.test.ts:257-266`, `:238-244`, `:268-286`, `:188-235`, `:246-254` ; `.github/workflows/release.yml:10-11`, `:112-113`, checkouts `:19`, `:33`, `:61`, `:86`, `:117`). Mineur 6 traité.

## Problèmes
Aucun.

## Pour l'humain
- RAS
