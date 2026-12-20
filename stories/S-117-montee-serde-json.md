# Story S-117 : Remise au vert de l'audit des dépendances (serde_json, vite, eslint, minimatch)

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-117-montee-serde-json.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-117 (tranche valeur 29 bis)
- Critères couverts : aucune spec ; exigence de clôture de `stack.md` (« Commandes de qualité », audit vert)
- Jobs servis : J-19
- Revue renforcée : non

## Objectif
Remettre `pnpm audit:deps` entièrement au vert, sans changement de comportement : volet cargo par la montée de `serde_json` à 1.0.157 ou plus dans `Cargo.lock`, volet pnpm par la correction des 7 vulnérabilités JS (2 critiques, 3 hautes, 2 modérées, dans `cross-spawn`, `vite`, `minimatch`).

## Critères d'acceptation
- **stack.md, Commandes de qualité (audit)** : `pnpm audit:deps` passe au vert de bout en bout : `cargo audit` sans avis ni erreur, puis `pnpm audit` sans aucune vulnérabilité restante.
- **plan.md S-117 (volet cargo)** : plus d'avis RUSTSEC-2026-0650, RUSTSEC-2026-0649 ni RUSTSEC-2026-0659 : `Cargo.lock` porte `serde_json` ≥ 1.0.157 ; `Cargo.toml` (crates et `src-tauri`) inchangé si sa contrainte `"1"` le permet.
- **Décision S-117.1 (volet pnpm)** : `pnpm audit` ne signale plus les vulnérabilités de `cross-spawn`, `vite` et `minimatch`, par la montée de `vite`, `eslint` et `minimatch` ou par `overrides` dans `pnpm-workspace.yaml`, au choix le plus petit changement qui rend `pnpm audit` vert. `pnpm-lock.yaml` reflète le résultat.
- **Décision S-117.1** : aucune exception d'audit n'est ajoutée à `auditConfig.ignoreGhsas` ; les deux exceptions existantes (`GHSA-gcqx-w48m-w2h4`, `GHSA-fc5q-39xc-vjpf`) restent telles quelles.
- **plan.md S-117** : les avertissements « unmaintained » de `keyring` (`zbus_names`, `zvariant`, `zvariant_derive`) restent des avertissements, hors périmètre ; aucune exception ajoutée.
- **plan.md S-117** : la limite `serde_json` est retirée de `notes-production.md`.
- **plan.md S-117** : aucun changement de comportement ; `pnpm lint`, `pnpm tauri build` (qui lance `vite build`), `pnpm test` et `pnpm e2e` restent verts avec les versions montées ; aucune entrée `CHANGELOG.md` (story technique).

## Décisions de l'humain
### Fiche (20/12/2026)
1. Les avis `pnpm audit` gardent `pnpm audit:deps` rouge : élargir S-117 ou story séparée ? : a) élargir S-117 aux avis `pnpm audit` (`cross-spawn`, `vite`, `minimatch`) ; montée de `vite`, `eslint`, `minimatch` ou `pnpm.overrides`, au choix le plus petit qui rend `pnpm audit` vert.

### Après la revue 1
- Mineur 1 (`cssparser-macros` renormalisé par cargo dans `Cargo.lock`, rien à corriger, `--locked` passe) : pris en compte (pour information).
- Avertissements `cargo audit` absents de `notes-production.md` (`chrono`, `paste`, `proc-macro-error`, `glib`, `heapless`, versions yanked de `serde`) : consignés dans `notes-production.md`, « Limites et risques acceptés » (d'office).

## Outillage
- Tests ciblés : `pnpm test:rs -p <crate> [<filtre>]` (Rust), `pnpm test:js <fichier> [-t <nom>]` (Vitest), `pnpm e2e <fichier> [-g <nom>]` (Playwright)
- Environnement local : aucun (aucun écran modifié ; les e2e lancent leur propre serveur)
- Fichiers générés : `src/lib/bindings.ts` par `pnpm gen:bindings` (à régénérer seulement si `pnpm tauri build` ou `pnpm check` signale un écart ; aucun changement attendu)
- Conventions : Conventional Commits en anglais ; travail direct sur `main` ; Node 26.13.0 (`.nvmrc`) et pnpm 12.18.0 fixés, à ne pas changer ; lint Rust (`pnpm lint:rs`) et ESLint (`pnpm lint`) sont deux commandes distinctes, toutes deux requises ; commandes lancées telles quelles, sans `| tail`, `| grep` ni `2>&1`

## Contexte technique
- `Cargo.lock` : `serde_json` est à 1.0.154 (entrée `name = "serde_json"`). Commande prévue : `cargo update -p serde_json`. Ne mettre à jour que ce paquet. Déjà fait au passage 1 (1.0.157, `cargo audit` vert) : ne pas y revenir.
- `crates/store/Cargo.toml` et `src-tauri/Cargo.toml` : `serde_json = "1"`, contrainte qui admet 1.0.157.
- `notes-production.md`, ligne `cargo audit (20/12/2026)` : mention des trois avis `serde_json` retirée au passage 1 ; garder celle des avertissements `keyring`.
- `pnpm audit:deps` = `cargo audit && pnpm audit` (`package.json`). Lancer `pnpm audit` seul pour lire les 7 avis et leurs versions corrigées.
- Dépendances JS autorisées par la décision S-117.1 : `vite` (actuellement `^8.3.6`), `eslint` (`^10.14.0`) et `minimatch` (transitif, déjà sous surcharge `"minimatch@<11.0.1": ">=11.0.1"`), plus `cross-spawn` par surcharge ou par la montée de son parent. `@sveltejs/vite-plugin-svelte`, `vitest` et `typescript-eslint` ne se montent que si la compatibilité avec la nouvelle version l'exige, et dans la plage de versions mineures/correctifs.
- `pnpm-workspace.yaml` : les surcharges (`overrides`) et `auditConfig.ignoreGhsas` y vivent (pnpm 12 ne lit plus le champ `pnpm` de `package.json`). Une surcharge s'écrit sur le modèle existant `"<paquet>@<plage vulnérable>": "<plage corrigée>"`.
- `package.json` : versions de `vite` et `eslint` dans `devDependencies`. Verrou : `pnpm-lock.yaml`, à régénérer par `pnpm install`.
- Ordre de préférence : d'abord une montée mineure ou de correctif dans la plage déjà déclarée (`pnpm update <paquet>`), puis une surcharge ; une montée majeure de `vite` ou d'`eslint` est un arrêt à signaler (cela change l'outillage fixé par `stack.md`), pas à faire.
- Vite alimente `pnpm tauri build`, `pnpm dev:web`, Vitest et le serveur des e2e : une régression de build se voit à `pnpm tauri build` et à `pnpm e2e`. ESLint : `pnpm lint` ; `eslint.config.*` ne se modifie pas pour contourner une règle, un échec de lint dû à la montée est un arrêt à signaler.
- Si une nouvelle version fait échouer un test, clippy ou un e2e, c'est un arrêt à signaler, pas une raison de toucher au code métier.

## Tests à écrire d'abord
Aucun test nouveau : la story ne change aucun comportement. La preuve est le résultat de `pnpm audit:deps` (rouge avant, vert après), plus la suite existante qui reste verte avec les versions montées.
- [x] Avant la mise à jour : `pnpm audit:deps` en échec sur `serde_json` 1.0.154 (constaté au passage 1)
- [x] Avant la montée JS : `pnpm audit` en échec avec 7 vulnérabilités (`cross-spawn`, `vite`, `minimatch`)
- [x] Après : `pnpm audit:deps` vert de bout en bout ; `Cargo.lock` : `serde_json` ≥ 1.0.157 ; `pnpm-lock.yaml` : versions corrigées de `vite`, `minimatch`, `cross-spawn`
- [x] Après : `pnpm lint`, `pnpm tauri build`, `pnpm test` et `pnpm e2e` verts avec les nouvelles versions

## Hors périmètre
- Les avertissements « unmaintained » de `keyring` et les dépendances qui les portent.
- Toute autre montée de dépendance (`reqwest`, `semver` sont à S-114), toute modification de `Cargo.toml` non nécessaire, tout changement de code Rust ou Svelte.
- Toute montée majeure de `vite`, d'`eslint` ou de Node/pnpm ; toute modification de la configuration ESLint ou Vite (règles, plugins) ; toute montée de dépendance JS que `pnpm audit` ne réclame pas.
- Toute nouvelle exception dans `auditConfig.ignoreGhsas`.
- `CHANGELOG.md`, `README.md`.

## Documentation à mettre à jour
- `notes-production.md` : limite `serde_json` retirée (fait) ; vérifier qu'aucune note ne mentionne encore les avis `pnpm audit` à la fin de la story.
- `stack.md`, ligne « Dépendances d'outillage acceptées » : seulement si une nouvelle surcharge `pnpm` est ajoutée (elle y est listée, comme `minimatch >= 11.0.1`) ; signaler à `/story`, qui fait la mise à jour. `dev` ne modifie pas `stack.md`.
- README et `.env.example` : rien à changer ; le README décrit déjà `pnpm audit:deps` et `cargo-audit`.

## Terminé quand
- [x] À chaque passage de `dev` : `pnpm test`, `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm tauri build`, plus les e2e liés au diff par « Tests ciblés » (les montées de `vite` et d'`eslint` touchent tout le front : lancer au moins un e2e par « Tests ciblés » pour vérifier que le serveur démarre)
- [x] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence (les deux changent ici : l'audit doit tourner et être vert, volets cargo et pnpm)
- [x] Documentation listée ci-dessus à jour
- [x] Verdict du reviewer : **validé**

## Journal
- Référence : `ad0c5e7`

| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | bloqué : `Cargo.lock` serde_json 1.0.157, `cargo audit` vert, notes-production.md mise à jour ; `pnpm audit:deps` reste rouge : `pnpm audit` trouve 7 vulnérabilités JS (cross-spawn, vite, minimatch), masquées jusqu'ici car `cargo audit` échouait en premier. `pnpm test` non terminé, `pnpm tauri build` non lancé. Question à l'humain : élargir S-117 aux avis pnpm ou story séparée | — |
| 2 | dev | terminé : `pnpm update vite cross-spawn minimatch --recursive` (`vite` 8.3.6 → 8.4.4, `package.json` `^8.4.4` ; `cross-spawn` 7.1.2, `minimatch` 11.0.19 dans `pnpm-lock.yaml`) ; aucune surcharge, aucune exception ; tests, lint, format, `pnpm tauri build`, e2e liés (launch, graph : 25) verts | — |
| 3 | reviewer | revue 1 : `stories/S-117-revue-1.md` | validé |
| 4 | story-runner | run de fin : `pnpm e2e` vert (840 tests) ; `pnpm audit:deps` vert (`cargo audit` 23 avertissements sans avis, `pnpm audit` sans vulnérabilité) | — |
