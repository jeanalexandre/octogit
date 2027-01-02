# Octogit

Client Git de bureau pour macOS (puces Apple et Intel), Windows x64 et Linux x64. Cœur en Rust (Tauri 2), interface en Svelte 5 et TypeScript.

## Où lire

- Cadrage : `docs/brief.md`, `docs/ux.md` (détail dans `docs/ux/`), `docs/maquettes/`, `docs/stack.md`.
- Comportement attendu : `docs/specs/`, un fichier par parcours, avec des critères d'acceptation numérotés (`CA-n`).
- Documentation tenue par les agents : `README.md`, `docs/architecture.md` (à créer par la première issue qui touche au découpage), `docs/local-setup.md`, `docs/release.md`, `docs/features/`.
- Limites connues et risques acceptés : `docs/known-limits.md`.
- Les numéros `S-n` du code et des specs sont les stories de l'ancienne méthode : issues fermées au label `story`, fiches et revues sous le tag `ksm-archive`.

`docs/specs/explorer-l-historique.md`, `docs/ux.md` et `docs/stack.md` sont longs : cherche la section utile avant de lire.

## Tenir les specs à jour

- Avant de coder, lis la spec du parcours touché par l'issue.
- Une PR qui change un comportement décrit dans `docs/specs/` met à jour la spec dans la même PR : critère modifié, ajouté ou retiré. Un nouveau parcours a sa propre spec.
- Un critère garde son numéro ; un nouveau critère prend le numéro suivant du fichier ; le numéro d'un critère retiré n'est pas réutilisé.
- Si l'issue contredit la spec, l'issue l'emporte : corrige la spec et dis-le dans les décisions de la PR. Si l'issue ne tranche pas, demande à l'humain.
- La spec décrit l'état livré : ni date, ni historique de révision ajoutés, git les garde.
- Un correctif qui rétablit le comportement déjà décrit, ou un changement purement technique, ne touche pas aux specs.

## Commandes de qualité

Lance-les sous cette forme exacte. Les tests n'affichent que les échecs et un résumé.

| Rôle                | Commande                                            | Conteneur de l'agent | CI                                 |
| ------------------- | --------------------------------------------------- | -------------------- | ---------------------------------- |
| Installation        | `pnpm install`                                      | oui                  | les trois systèmes                 |
| Formatage           | `pnpm format:check` (`pnpm format` corrige)         | oui                  | Linux                              |
| Lint de l'interface | `pnpm lint`                                         | oui                  | Linux                              |
| Types               | `pnpm check`                                        | oui                  | Linux, et dans chaque build        |
| Lint Rust           | `pnpm lint:rs`                                      | oui                  | les trois (Windows sans les tests) |
| Tests               | `pnpm test`                                         | oui                  | macOS et Linux ; Windows à part    |
| Tests ciblés, front | `pnpm test:js <fichier> [-t <nom>]`                 | oui                  | non                                |
| Tests ciblés, Rust  | `pnpm test:rs -p <crate> [<filtre>]`                | oui                  | non                                |
| E2E ciblés          | `pnpm e2e <fichier> [-g <nom>]`                     | oui                  | non                                |
| E2E complets        | `pnpm e2e`                                          | non                  | Linux                              |
| Audit               | `pnpm audit:deps`                                   | oui                  | Linux                              |
| Build               | `pnpm build` (interface), puis `pnpm tauri build`   | `pnpm build` seul    | les trois systèmes                 |
| Types générés       | `pnpm gen:bindings`, après un changement du contrat | oui                  | non                                |
| Version             | `pnpm release:prepare [X.Y.Z]`, par l'humain        | non                  | non                                |

- Sous Windows, `pnpm test:rs --workspace --no-fail-fast` et `pnpm test:js` tournent dans la CI sans la bloquer, jusqu'à l'issue de portabilité des tests. Lis quand même leurs journaux quand tu touches à du code propre à Windows.
- Trois e2e sensibles au temps ont échoué sous Linux : `e2e/graph-width.spec.ts`, `e2e/git-absent.spec.ts` (CA-23), `e2e/graph.spec.ts` (10 000 commits). Leur échec dans le conteneur ne prouve pas un défaut : la CI, qui relance deux fois un test en échec, tranche.
- Les e2e tournent sur le système réel : tout raccourci s'écrit `ControlOrMeta+…` (Cmd sous macOS, Ctrl ailleurs), et un libellé de raccourci suit `process.platform`. Seuls les tests de Git absent simulent un système (`test_os`). Sous Linux, `e2e/fonts.conf` impose Liberation Sans, sans quoi les tests de largeur échouent.
- Lance l'interface et les e2e par les scripts pnpm, jamais par `npx playwright` ni `cargo run` : eux seuls lisent `.env.local`.
- `.github/workflows/` ne se modifie pas : si la CI doit changer, demande à l'humain.

## Conventions

- Langues : cadrage, specs et `CHANGELOG.md` en français ; `README.md`, `docs/local-setup.md`, `docs/release.md` et `docs/features/` en anglais ; code, identifiants et textes de l'interface en anglais ; commentaires du code en français.
- Commits : Conventional Commits, en anglais. Une branche et une PR vers `main` par issue.
- Nommage : `snake_case` en Rust, `camelCase` en TypeScript, composants et écrans Svelte en `PascalCase`, au nom exact de `docs/ux.md`.
- Dossiers : crates dans `crates/` ; commandes et événements Tauri, sans logique, dans `src-tauri/` ; écrans dans `src/lib/screens/`, composants dans `src/lib/components/` ; e2e dans `e2e/`, dépôts d'exemple dans `fixtures/`.
- Couleurs : seulement par les tokens de `src/lib/styles/tokens.css`, écrits à partir de `docs/ux/tokens.md`.
- `src/lib/bindings.ts` est généré : jamais édité à la main.
- Chaque critère d'acceptation traité est couvert par au moins un test, sauf les exceptions listées dans `docs/stack.md`. Aucun test n'appelle GitHub.
- Un changement visible par l'utilisateur ajoute son entrée sous « Unreleased » de `CHANGELOG.md`. Un changement purement technique n'ajoute rien.
- Dépendances : voir « Ajouter une dépendance » dans `docs/stack.md`.
