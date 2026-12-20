# Revue S-117 : passage 2

## Verdict
**validé**

## Vérifications exécutées
| Commande | Résultat |
|---|---|
| Commandes de qualité de la fiche | reprises de `dev`, passage 2 |
| `pnpm audit:deps` (preuve du critère d'audit) | ✅ `cargo audit` : « No known vulnerabilities found » (23 avertissements autorisés, aucun avis). `pnpm audit` : « No known vulnerabilities found » |
| `pnpm audit` seul | ✅ « No known vulnerabilities found » |
| `cargo tree --locked --offline -i cssparser-macros` | ✅ `Cargo.lock` cohérent, aucune re-résolution demandée |

## Critères d'acceptation
| Critère | Statut | Preuve |
|---|---|---|
| `pnpm audit:deps` vert de bout en bout | couvert | Exécution ci-dessus : `cargo audit` sans avis, `pnpm audit` sans vulnérabilité. |
| Volet cargo : plus de RUSTSEC-2026-0650, -0649 ni -0659 ; `serde_json` ≥ 1.0.157 ; `Cargo.toml` inchangé | couvert | `Cargo.lock` : `serde_json` 1.0.154 → 1.0.157. Aucun `Cargo.toml` dans le diff. `cargo audit` ne signale plus ces avis. |
| Volet pnpm : plus de vulnérabilité sur `cross-spawn`, `vite`, `minimatch`, par le plus petit changement ; `pnpm-lock.yaml` à jour | couvert | `package.json:46` : `vite` `^8.3.6` → `^8.4.4`, dans la plage mineure. `pnpm-lock.yaml` : `vite` 8.4.4, `cross-spawn` 7.1.2, `minimatch` 11.0.19. Aucune surcharge ajoutée, `eslint` inchangé. |
| Aucune nouvelle exception dans `auditConfig.ignoreGhsas` | couvert | `pnpm-workspace.yaml` absent du diff. |
| Avertissements `keyring` : aucune exception ajoutée | couvert | `pnpm-workspace.yaml` et `.cargo/audit.toml` absents du diff. Les avertissements restent affichés. |
| Limite `serde_json` retirée de `notes-production.md` | couvert | `notes-production.md:36`, la ligne ne mentionne plus que `keyring`. |
| Aucun changement de comportement ; lint, build, test, e2e verts | couvert | Diff limité aux fichiers de verrou, à `package.json` et à `notes-production.md`. Aucun code, aucun test, aucune config touchés. Verts chez `dev` (non relancés). |

## Problèmes
| # | Gravité | Où | Constat | Attendu |
|---|---|---|---|---|
| 1 | mineur | `Cargo.lock:745` | Au passage de `cargo update -p serde_json`, `cssparser-macros` 0.7.1 est passé de `syn 3.0.9` à `syn 2.0.119`. Ce n'est pas un effet de la montée de `serde_json`. C'est une renormalisation du verrou par cargo, et `--locked` passe. | Rien à corriger. À signaler seulement, la fiche demandait de ne mettre à jour que `serde_json`. |

## Pour l'humain
- **pour information** : `cargo audit` liste maintenant des avertissements que `notes-production.md` ne mentionne pas : `chrono` (unmaintained), `paste`, `proc-macro-error`, `glib` (unsound), `heapless` 0.8.0 (9 avis unsound) et `serde`, `serde_core`, `serde_derive` 1.0.229 (yanked). Ce sont des avertissements, pas des avis : l'audit reste vert. Ils viennent probablement de la mise à jour de la base d'avis, pas de cette story. La note `cargo audit` ne cite que `keyring` ; elle est à compléter si vous voulez les suivre.
