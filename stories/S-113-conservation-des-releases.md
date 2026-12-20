# Story S-113 : Conservation des releases (installateurs gardés pour les 3 précédentes)

> Générée par `/story` à partir d'une ligne du backlog de `plan.md`, juste avant l'implémentation.
> Fichier : `stories/S-113-conservation-des-releases.md`. Seule entrée de `dev` avec les fichiers qu'elle cite.

## Source
- Plan : `plan.md`, ligne S-113 (tranche valeur 29)
- Critères couverts : `specs/distribuer-et-mettre-a-jour.md` CA-8, CA-15 (partie releases : la notification et le changelog d'Octogit sont en S-114 et S-115)
- Jobs servis : J-21
- Revue renforcée : oui (données : purge des installateurs des anciennes releases ; déploiement : nouveau workflow GitHub Actions déclenché par la promotion d'une release)

## Objectif
Un second workflow, déclenché quand l'humain promeut une release en stable, supprime les installateurs des releases stables au-delà de la release promue et de ses 3 précédentes (pages et changelogs gardés ; pré-versions, brouillons et releases retirées ni comptés ni touchés), et le README documente la procédure de retrait d'une version défectueuse.

## Critères d'acceptation
- **distribuer-et-mettre-a-jour CA-8** : Étant donné une nouvelle version stable publiée, alors la page des releases GitHub garde téléchargeables les installateurs des trois systèmes pour les deux ou trois versions stables qui la précèdent, et pour aucune version stable plus ancienne.
- **distribuer-et-mettre-a-jour CA-15** : Étant donné la version 1.2.0 installée et la release 1.3.0 retirée des releases GitHub ou repassée en pré-version, alors Octogit n'en affiche aucune notification ni aucun changelog, et les versions stables de CA-8 se comptent sans elle ; étant donné la version 1.3.0 installée puis retirée et la release stable 1.2.1 publiée, aucune notification ne propose la version 1.2.1.
  Portée de la story : seulement « les versions stables de CA-8 se comptent sans elle » et la procédure de retrait. Aucune notification ici (S-114, S-115).

## Décisions de l'humain
### Fiche (20/12/2026)
1. Ordre des versions stables (dernière, précédentes) : a) par numéro de version semver (décision de l'humain, S-113.1, 20/12/2026)
2. Moment de la purge : b) à la promotion par l'humain, par un second workflow déclenché par `release: published` (fichier propre, pas la fin du workflow de S-111) ; la release promue compte comme la plus récente. S-111.1 a été tranchée a (release toujours créée en pré-version, promue à la main), S-111.3 a (aucune action tierce) (décision de l'humain, S-113.2, 20/12/2026)
### Après la revue 1
- Point « à décider » (`published` et `released` ensemble : deux runs sur une publication directe en stable) : traiter (d'office) : la fiche prévoit déjà d'ajouter `released` aux `types` ; on garde les deux types et on sérialise par `concurrency` (`cancel-in-progress: false`), comme le reviewer le propose. Pas de nouvelle décision de périmètre.
- Pour information (workflow lu dans le commit du tag) : pris en compte (pour information) ; reporté dans les notes de production.

## Outillage
- Tests ciblés : Vitest `pnpm test:js <fichier> [-t <nom>]` (= `vitest run --reporter=dot`) ; Rust `pnpm test:rs -p <crate> [<filtre>]` (= `cargo test -q`) ; Playwright `pnpm e2e <fichier> [-g <nom>]` (lit `.env.local`)
- Environnement local : aucun (le workflow ne se lance qu'à distance ; le script qu'il appelle se teste par Vitest, sur des listes de releases d'exemple, sans appel réel à GitHub)
- Fichiers générés : aucun
- Conventions : tests Vitest sous `src/**/*.test.ts` (`vite.config.ts`, `include`) ; `package.json` est `"type": "module"` ; sortie des tests : échecs et résumé seulement (drapeaux portés par les scripts de `package.json`) ; Conventional Commits en anglais, travail direct sur `main`, aucun push sans validation humaine ; aucun secret de signature, aucun plugin `updater` de Tauri ; variables des tests fixées dans les commandes ou un fichier versionné, jamais héritées du shell ; jamais d'appel réel à GitHub dans les tests ; dépendances : aucune nouvelle (Node standard)

## Contexte technique
Sources : `stack.md` (« Livraison », « Distribution et mise à jour », « CI », « Écarts et ADR »), `adr/0001-workflow-de-release-par-story.md`, fiche `stories/S-111-workflow-de-release.md`.
- **Dépend de S-111** : `.github/workflows/release.yml` n'existe pas encore au moment où cette fiche est écrite (seul `.github/dependabot.yml` existe). S-111 le crée : déclencheur tags `v*.*.*`, trois jobs de build, un job de publication qui crée la release d'un coup **toujours en pré-version** (S-111.1 a), la promotion en stable étant faite à la main par l'humain après la vérification des collègues ; permissions `contents: write` seulement ; aucune action tierce (S-111.3 a, seulement `actions/*`, shell et `gh`) ; trois fichiers attachés par release (`.dmg`, `.exe`, `.deb`) ; changelog tiré de `CHANGELOG.md`. Cette story ne modifie pas `release.yml`.
- **Règle de conservation** (`stack.md`, « Distribution et mise à jour » ; plan) : parmi les releases publiées (ni brouillon, ni pré-version, tag de forme `vX.Y.Z`), on garde les installateurs de la release promue (la plus récente) et des 3 précédentes (4 au total) ; ceux des releases stables plus anciennes sont supprimés. La page de release, son changelog et son tag restent. Aucune pré-version ni brouillon n'est compté ni touché. Une release supprimée n'apparaît plus dans la liste de l'API ; une release repassée en pré-version porte `prerelease: true` : dans les deux cas elle ne compte pas (CA-15). Ordre des versions : semver (décision 1), `1.10.0` après `1.9.0`. La release promue est la référence : toujours gardée, comptée comme la plus récente ; les autres sont rangées par semver pour désigner les 3 précédentes. Cas normal (la promue porte le plus grand numéro) : les 4 plus grands numéros stables.
- **Second workflow** : nouveau fichier `.github/workflows/conservation.yml` (nom à ajuster si S-111 impose une convention). Déclencheur : `release` avec `types: [published]` (décision 2) ; la version courante est `github.event.release.tag_name`. Un seul job, `ubuntu-22.04`, permissions `contents: write` seulement, aucune action tierce (le dépôt est récupéré seulement si le script n'est pas déjà disponible autrement : `actions/checkout` est autorisé, c'est une action `actions/*`). Le job ne s'exécute pas si la release de l'événement est une pré-version ou un brouillon (`github.event.release.prerelease` ou `draft` vrai) : une pré-version créée par le workflow de S-111 ne purge rien. Étapes : récupère le script, liste les releases par `gh api` paginé (le CLI `gh` est préinstallé, jeton `GITHUB_TOKEN` passé en `GH_TOKEN`), passe le résultat et la version courante au script, supprime chaque asset rendu par `gh api -X DELETE repos/<repo>/releases/assets/<id>`. Vérifier la forme de la sortie paginée de `gh` (tableaux concaténés ou `--slurp`) et la faire accepter par le script. Si la purge échoue, la release reste publiée : le job échoue visiblement sans la défaire. À vérifier dans la documentation GitHub et à signaler dans la revue : l'événement `published` couvre la création d'une release publiée directement, et la promotion d'une pré-version en release est annoncée par `released` ; si `published` seul ne se déclenche pas à la promotion, ajouter `released` aux `types` et garder la garde sur `prerelease`, sans changer le reste. Les releases créées par `GITHUB_TOKEN` (workflow de S-111) ne déclenchent pas d'autre workflow : la création en pré-version ne lance donc pas la purge.
- **Script** : un script Node (`scripts/`, extension `.mjs` ou `.js` : le repo est en modules), sans dépendance, qui reçoit la liste des releases (JSON) et la version courante (tag de la release promue), et rend la liste des assets à supprimer (identifiant, nom, tag de leur release). Fonction pure testable, plus une entrée en ligne de commande. Il ne rend jamais d'identifiant de release ni de tag : il ne peut donc supprimer que des assets. Sécurité : liste vide, JSON invalide, aucune release stable trouvée ou version courante absente des releases stables de la liste (pré-version, brouillon, retirée) : il ne supprime rien et sort en erreur. Idempotent : une release dont les assets sont déjà supprimés ne donne rien.
- **Données de test** : listes d'exemple JSON versionnées ou fabriquées dans le test (champs utiles de l'API : `id`, `tag_name`, `draft`, `prerelease`, `assets[].id`, `assets[].name`), couvrant : plus de 4 stables, exactement 4, pré-version plus récente que toutes, brouillon, tag non conforme, `1.10.0` contre `1.9.0`, release sans asset, liste vide, release promue qui n'est pas le plus grand numéro.
- **Fichiers à toucher** : nouveau `.github/workflows/conservation.yml`, nouveau script sous `scripts/`, nouveau fichier de tests sous `src/` (par exemple `src/conservation-releases.test.ts`), README. `release.yml` et son test (S-111) restent intacts et verts.
- **README** : section « Livraison » (réécrite par S-111) : ajouter la conservation (déclenchée à la promotion en stable) et la procédure de retrait. Procédure à écrire : une version défectueuse se retire à la main sur `jeanalexandre/octogit` : Releases › la release › Delete (la release disparaît) ou Edit › cocher « Set as a pre-release » (elle reste visible mais ignorée d'Octogit) ; le tag peut rester ; la release retirée n'est plus comptée : à la prochaine promotion, une release stable plus ancienne entre dans les 4 gardées, mais une purge déjà faite est définitive (les installateurs supprimés ne reviennent pas) ; pour revenir à un build plus ancien encore gardé, on installe l'installateur de sa release. Préciser que la purge ne part qu'à la promotion en stable : tant que la release reste en pré-version, rien n'est supprimé.
- **Hors de portée de l'agent** : le workflow ne s'exécute pas ici ; seuls le script et la forme du fichier se testent. Le premier vrai run est l'humain, à la promotion d'une pré-version posée pour S-111.

## Tests à écrire d'abord
- [ ] CA-8 → test Vitest du script, liste de 6 stables (1.0.0 à 1.5.0 et une ancienne), version courante la plus récente : les assets des 4 plus récentes sont gardés, ceux des deux plus anciennes sont rendus ; exactement 4 stables : rien à supprimer
- [ ] CA-8 → test Vitest : ordre par numéro de version (`1.10.0` après `1.9.0`) ; rien d'autre que des assets n'est rendu (ni release, ni tag)
- [ ] CA-8 → test Vitest : release promue qui n'est pas le plus grand numéro : elle est gardée et comptée avec les 3 plus récentes des autres ; ses assets ne sont jamais rendus
- [ ] CA-8 → test Vitest : une pré-version et un brouillon, même plus récents que toutes les stables, ne sont ni comptés ni touchés ; un tag qui n'a pas la forme `vX.Y.Z` est ignoré
- [ ] CA-15 → test Vitest : avec une release repassée en pré-version (ou absente de la liste), les versions stables se comptent sans elle : la plus ancienne des 4 gardées est alors celle qu'on aurait supprimée avec elle
- [ ] CA-8 → test Vitest de sécurité : liste vide, JSON invalide, aucune stable, version courante absente ou pré-version : rien n'est rendu et le code de sortie est en erreur ; une release sans asset ne donne rien (idempotence)
- [ ] CA-8 → test Vitest de `.github/workflows/conservation.yml` (lecture du texte) : déclenché par `release` de type `published` (et `released` seulement si la vérification du contexte l'a imposé) et par rien d'autre (ni tag, ni `push`, ni `schedule`) ; garde qui écarte une pré-version et un brouillon ; aucune autre permission que `contents: write` ; aucune action tierce (seulement `actions/*`) ; ne supprime que des assets (`releases/assets/`), jamais `releases/<id>` ni un tag
- [ ] CA-8 → test Vitest : `.github/workflows/release.yml` ne contient aucune étape de purge (la conservation n'est pas dans le workflow de S-111)
- [ ] CA-15 → test Vitest : le README contient la procédure de retrait (suppression de la release ou passage en pré-version), la règle de conservation et le fait que la purge part à la promotion en stable

## Hors périmètre
- Le workflow de release lui-même, la version tirée du tag, les notes de release, le `CHANGELOG.md` (S-111) ; `AboutDialog` (S-112) ; crate `update`, notification, changelog, ignorance des pré-versions par Octogit (S-114, S-115) ; `DataTooNew` et sauvegardes `.bak` (S-116).
- Modifier `release.yml` : la purge n'y entre pas.
- Supprimer des releases, des tags ou des changelogs : la purge ne touche que les assets.
- Retrait automatique d'une version défectueuse : il reste manuel.
- Toute action tierce, tout secret, tout autre déclencheur que `release` (`published`), toute autre CI (Dependabot et le reste restent à l'humain, ADR 0001).
- Poser un tag, pousser sur GitHub, créer, promouvoir ou supprimer une release : l'humain seul.

## Documentation à mettre à jour
- README, section « Livraison » : règle de conservation (release promue et 3 précédentes, installateurs seuls supprimés, purge à la promotion en stable) ; nouvelle sous-section « Retirer une version défectueuse » (procédure ci-dessus, effet sur le décompte).
- README, « Organisation du repo » : ajouter `.github/workflows/conservation.yml` et le script de conservation à la ligne des scripts de S-111.
- `.env.example` : aucun changement (aucune variable nouvelle).
- Rattrapage : la section « Livraison » du README décrit encore une publication manuelle (« Aucune automatisation ni CI de release », version à monter dans `package.json`) : S-111 la réécrit ; si ce n'est pas fait au moment de cette story, le signaler plutôt que de réécrire à sa place. `.env.example` et le reste du README reflètent l'état actuel.

## Terminé quand
- [ ] À chaque passage de `dev` : `pnpm lint:rs`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm tauri build`, plus les tests ciblés : `pnpm test:js src/conservation-releases.test.ts` (fichier des tests du script et des deux workflows) et le test de `release.yml` de S-111 (`pnpm test:js src/livraison.test.ts` si S-111 y a mis ses tests, sinon le fichier qu'elle a créé)
- [ ] Avant le commit, une fois, par l'agent story-runner : `pnpm e2e` ; `pnpm audit:deps` seulement si `pnpm-lock.yaml` ou `Cargo.lock` a changé depuis la Référence
- [ ] Documentation listée ci-dessus à jour
- [ ] Vérification manuelle (hors `dev`, par l'humain, à la première promotion en stable avec plus de 4 releases stables) : le workflow de conservation se lance à la promotion et pas à la création de la pré-version ; la page de la release la plus ancienne n'a plus d'installateur ; son changelog et son tag restent ; les 4 plus récentes gardent leurs trois installateurs
- [ ] Verdict du reviewer : **validé**

## Journal
- Référence : `89b8dbd`

<!-- Rempli par l'agent story-runner : une ligne par passage dev ou reviewer. -->
| # | Agent | Résultat | Verdict |
|---|---|---|---|
| 1 | dev | terminé (rouge non constaté : code écrit avant les tests ; 1251 tests, lint, build verts) | — |
| 1 | reviewer (opus) | 2 bloquants : `released` absent des déclencheurs (la promotion ne lance pas la purge), test d'ordre semver non discriminant | à corriger (`stories/S-113-revue-1.md`) |
| 2 | dev | terminé (rouges constatés pour l'ordre semver, les types `published`/`released`, la sérialisation ; 1252 tests, lint, build verts) | — |
| 2 | reviewer (opus) | bloquants 1 et 2 levés, aucun problème | validé (`stories/S-113-revue-2.md`) |
| fin | run de fin | `pnpm e2e` vert (840 tests) ; `pnpm audit:deps` non lancé (aucun fichier de verrouillage modifié depuis `89b8dbd`) | — |
