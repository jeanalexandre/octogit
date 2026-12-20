# Story S-117 : Montée de serde_json pour remettre l'audit au vert

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-117-montee-serde-json.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-117 (tranche valeur 29 bis)
- Critères couverts : aucune spec ; exigence de clôture de `stack.md` (« Commandes de qualité », audit vert)
- Jobs servis : J-19
- Revue renforcée : non

## Objectif
Monter `serde_json` à 1.0.157 ou plus dans `Cargo.lock` pour que `pnpm audit:deps` passe au vert, sans changement de comportement.

## Critères d'acceptation
- **stack.md, Commandes de qualité (audit)** : `pnpm audit:deps` passe au vert : plus d'avis RUSTSEC-2026-0650, RUSTSEC-2026-0649 ni RUSTSEC-2026-0659 (`serde_json` 1.0.154, correctif ≥ 1.0.157).
- **plan.md S-117** : `Cargo.lock` porte `serde_json` ≥ 1.0.157 ; `Cargo.toml` (racine des crates et `src-tauri`) inchangé si sa contrainte `"1"` le permet.
- **plan.md S-117** : les avertissements « unmaintained » de `keyring` (`zbus_names`, `zvariant`, `zvariant_derive`) restent des avertissements, hors périmètre ; aucune exception ajoutée.
- **plan.md S-117** : la limite `serde_json` est retirée de `notes-production.md`.
- **plan.md S-117** : aucun changement de comportement ; aucune entrée `CHANGELOG.md` (story technique).

## Outillage
- Tests ciblés : `pnpm test:rs -p <crate> [<filtre>]` (Rust), `pnpm test:js <fichier> [-t <nom>]` (Vitest), `pnpm e2e <fichier> [-g <nom>]` (Playwright)
- Environnement local : aucun (aucun écran touché)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (à régénérer seulement si `pnpm tauri build` ou `pnpm check` signale un écart ; aucun changement attendu)
- Conventions : Conventional Commits en anglais ; travail direct sur `main` ; lint Rust (`pnpm lint:rs`) et ESLint (`pnpm lint`) sont deux commandes distinctes, toutes deux requises ; commandes lancées telles quelles, sans `| tail`, `| grep` ni `2>&1`

## Contexte technique
- `Cargo.lock` : `serde_json` est à 1.0.154 (entrée `name = "serde_json"`, vers la ligne 4598). Commande prévue : `cargo update -p serde_json`. Ne mettre à jour que ce paquet, pas le reste du lockfile.
- `crates/store/Cargo.toml` (ligne 10) et `src-tauri/Cargo.toml` (ligne 24) : `serde_json = "1"`, contrainte qui admet 1.0.157. Ne les modifier que si la mise à jour échoue.
- `notes-production.md`, ligne `cargo audit (20/12/2026)` : retirer la mention des trois avis `serde_json` ; garder celle des avertissements `keyring` (`zbus_names`, `zvariant`, `zvariant_derive`).
- `pnpm audit:deps` = `cargo audit && pnpm audit` (`package.json`). Les exceptions `pnpm` existantes (`auditConfig.ignoreGhsas` de `pnpm-workspace.yaml`) ne changent pas.
- Si la nouvelle version de `serde_json` fait échouer un test ou clippy, c'est un arrêt à signaler, pas une raison de toucher au code métier.

## Tests à écrire d'abord
Aucun test nouveau : la story ne change aucun comportement. La preuve est le résultat de `pnpm audit:deps` (rouge avant, vert après), plus la suite existante qui reste verte.
- [ ] Avant la mise à jour : constater `pnpm audit:deps` en échec sur `serde_json` 1.0.154
- [ ] Après : `pnpm audit:deps` vert, `Cargo.lock` : `serde_json` ≥ 1.0.157

## Hors périmètre
- Les avertissements « unmaintained » de `keyring` et les dépendances qui les portent.
- Toute autre montée de dépendance (`reqwest`, `semver` sont à S-114), toute modification de `Cargo.toml` non nécessaire, tout changement de code Rust ou Svelte.
- `CHANGELOG.md`, `README.md`.
- Les exceptions d'audit `pnpm` (`deepmerge`, `picomatch`).

## Documentation à mettre à jour
- `notes-production.md` : retirer la limite `serde_json` (voir Contexte technique).
- README et `.env.example` : rien à changer pour cette story ; le README décrit déjà `pnpm audit:deps` et `cargo-audit`.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (aucun attendu)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence (`Cargo.lock` change ici : l'audit doit tourner et être vert)
- [ ] Documentation listée ci-dessus à jour
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `<commit>`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
