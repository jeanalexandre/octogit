# Revue S-116 : passage 1

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 1 |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-store` | ✅ 59 + 7 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-platform distribuer_et_mettre_a_jour_ca_9` | ✅ 1 test |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:rs -p octogit-app --test data_check` | ✅ 2 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit test:js src/lib/components/DataVersionError.test.ts src/App.data-version.test.ts` | ✅ 7 tests |
| `pnpm --dir /Users/jaja/Dev/Perso/octogit e2e e2e/data-version-error.spec.ts` | ✅ 4 tests |
| Contre-épreuve hors dépôt : copie où `write_atomically` n'appelle plus `guard` ni `back_up_before_migration`, puis `test:rs -p octogit-store` | ✅ rouge attendu : 5 échecs |
| Captures Playwright jetables, `pnpm dev:web` démarré puis arrêté | ✅ fichiers de données identiques après affichage, aucun `.bak` |

Tests transmis sans rouge probant, jugés :
- **Tests `store`** : rouge prouvé par la contre-épreuve.
- **Test `platform`** : épingle la constante ; tout renommage du service le fait échouer.
- **`src-tauri/tests/data_check.rs`** : compare la valeur complète ; un contrôle qui rendrait toujours `None` échouerait.
- **e2e CA-16** : exige texte, focus et journal d'ouverture ; échoue sans la fonctionnalité.

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| distribuer-et-mettre-a-jour CA-9 | couvert | `crates/store/src/lib.rs:1692`, `:1730`, `:1753`, `:1782`, `:1795`, `:1834`, `:1848` ; `crates/platform/src/lib.rs:984` ; `e2e/data-version-error.spec.ts:91` |
| distribuer-et-mettre-a-jour CA-16 | couvert | `crates/store/src/lib.rs:1613`, `:1631`, `:1657`, `:1669` ; `src-tauri/tests/data_check.rs:27` ; `src/App.data-version.test.ts:55` ; `src/lib/components/DataVersionError.test.ts` ; `e2e/data-version-error.spec.ts:46` |

## Interface
| Écran · état · taille | ux.md et maquette | Écart |
|---|---|---|
| `DataVersionError` · affichée · 1500×900 | conforme | — |
| `DataVersionError` · affichée · 1280×720 | conforme (pas de débordement, Tab sur Quit, focus visible, texte >= 12 px) | — |
| `Welcome` · démarrage normal · 1500×900 et 1280×720 | conforme, comme avant | — |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `crates/store/src/lib.rs:1657` | Le nom du test promet « other files stay unwritten by it ». Le test ne vérifie que le fichier nommé par l'erreur. | Renommer le test, ou vérifier que `profiles.json` est resté identique après le contrôle. |
| 2 | mineur | `e2e/data-version-error.spec.ts:91` | Le test « second pont » relance le même build sur le même dossier : il passerait même si le format ou le nom du trousseau changeait. CA-9 reste couvert par les tests Rust. | Garder les tests Rust comme preuve de CA-9 ; le commentaire de l'e2e dit qu'il vérifie la relecture à format égal, pas une version plus ancienne. |

## Pour l'humain
- **pour information** : la protection ne vaut qu'à partir de la première version qui contient cette story. Les versions déjà publiées lisent un format plus récent comme « vide » et l'écrasent à la prochaine écriture. Exemple : un futur changement de format, puis réinstallation d'une release antérieure à S-116 : données perdues sans copie, la copie `.bak` n'étant faite que lors d'une migration vers l'avant.
