# Revue S-111 : passage 1

## Verdict
**à corriger**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/release.test.ts src/livraison.test.ts` | ✅ 45/45 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/release.test.ts` (relance, stabilité) | ✅ 26/26 |
| Contre-épreuve : copie du projet hors dépôt, `release.yml` muté (4 mutations : (a) `build-linux` sur `ubuntu-24.04`, (b) `publish` en `needs: [changelog, build-macos, build-windows]`, (c) `permissions: write-all` dans `publish`, (d) notes remplacées par `--generate-notes`, `release-notes.mjs` jamais appelé), puis `test:js src/release.test.ts` | attendu ❌, obtenu ✅ 26/26 : aucune des 4 mutations n'est détectée |
| `git status --short` après la revue | inchangé |

## Critères d'acceptation
| Critère | Statut | Preuve (test ou fichier:ligne) |
|---|---|---|
| distribuer-et-mettre-a-jour CA-1 | partiel | Tiennent : tests des scripts (version, extraction du changelog, notes), test de `CHANGELOG.md`, tests du workflow sur le déclencheur, les formats, `--prerelease`, l'ordre changelog puis builds, les actions limitées à `actions/*`. Ne tiennent pas : tests du workflow sur la dépendance de publication, le runner Linux, les droits et le câblage des notes (problèmes 1 à 4), mutations (a) à (d) non détectées. |
| distribuer-et-mettre-a-jour CA-2 | couvert (partie automatique) ; vérification manuelle à jouer | `src/livraison.test.ts:106` ; liste de vérification manuelle dans `README.md:225-230` |
| distribuer-et-mettre-a-jour CA-3 | vérification manuelle à jouer | `README.md:230`, comme la fiche le prévoit |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | bloquant | src/release.test.ts:204-215 | Le test vérifie seulement que `needs` de `publish` compte 3 entrées, pas lesquelles. Mutation (b) passe. Une release pourrait partir sans le `.deb`. | Vérifier que l'ensemble de `needs` vaut exactement `{build-macos, build-windows, build-linux}`. |
| 2 | bloquant | src/release.test.ts:186-190 | `runs-on: ubuntu-22.04` est cherché dans tout le fichier : `changelog` et `publish` suffisent. Mutation (a) passe. Un `.deb` construit sur 24.04 ne s'installe plus sur 22.04. | Vérifier le runner dans le bloc de chaque job de build (`dmg` sur `macos-14`, `nsis` sur `windows-latest`, `deb` sur `ubuntu-22.04`). |
| 3 | bloquant | src/release.test.ts:204-238 | Aucun test ne vérifie que la release reçoit les notes assemblées. Mutation (d) passe. | Dans `publish`, vérifier dans l'ordre : sortie de `changelog-section.mjs` passée à `release-notes.mjs --changelog`, sortie de ce dernier dans le fichier donné à `--notes-file` de `gh release create`, ni `--generate-notes` ni `--notes `. |
| 4 | bloquant | src/release.test.ts:198-202 | Le test ne lit que les lignes `clé: read\|write\|none` et `permissions:` en colonne 0. Mutation (c) passe. | Relever toutes les clés `permissions:`, à toute indentation, refuser `write-all`, `read-all` et toute permission autre que `contents`. À faire suivre la correction du problème 5. |
| 5 | bloquant | .github/workflows/release.yml:9-10, 28, 54, 77 | Sécurité : `contents: write` pour tout le workflow. Les jobs de build lancent `pnpm install`, scripts de build et `build.rs` tiers, et `actions/checkout` laisse le `GITHUB_TOKEN` en écriture dans `.git/config`. Une dépendance compromise pourrait pousser du code ou un tag, ou modifier une release. | `permissions: contents: read` (ou `{}`) au niveau du workflow, `contents: write` sur le seul job `publish`. `persist-credentials: false` sur les `actions/checkout` de `changelog` et des builds. Adapter le test du problème 4. |
| 6 | mineur | src/release.test.ts:115-122 | Le cas « seulement Unreleased » vérifie le code de sortie mais pas le message. | Ajouter `expect(run.stderr).toMatch(/1\.3\.0/)`. |

## Pour l'humain
- RAS
