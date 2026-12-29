# ADR 0001 : workflow de release écrit par une story

- Date : 19/12/2026
- Statut : validé par l'humain ; déclenchement par tag remplacé par l'ADR 0002

## Contexte

`docs/stack.md` hérite « CI : gérée par l'humain ». Mais `docs/specs/distribuer-et-mettre-a-jour.md` (CA-1, CA-2) exige un installateur par système (macOS, Windows, Linux) pour chaque version, et un build natif demande une machine de chaque système. L'humain n'a que macOS.

## Décision

Un workflow GitHub Actions, un job par système (macOS puces Apple, Windows x64, Ubuntu x64), déclenché par un tag `vX.Y.Z`, construit les trois installateurs et les attache à la release avec le changelog. Il est écrit par une story, pas à la main. Le reste de la CI reste géré par l'humain.

## Conséquences

- Le workflow est versionné dans `.github/workflows/` et revu comme le reste du code.
- Aucun secret de signature : installateurs non signés (`docs/stack.md`, « Signature, notarisation »).
- Dépôt public : minutes de build gratuites.
- Dependabot et les autres vérifications restent à la charge de l'humain.
