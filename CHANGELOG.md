# Changelog

Chaque story ajoute ses changements visibles par l'utilisateur sous « Unreleased ». Avant de poser le tag `vX.Y.Z`, renommer « Unreleased » en `## X.Y.Z`.

## Unreleased

- Release : un tag `vX.Y.Z` construit et publie un installateur pour macOS (puces Apple, `.dmg`), Windows x64 (`.exe`) et Ubuntu x64 (`.deb`), avec les étapes de premier lancement de chaque système.
- La version d'Octogit vient du tag ; un build local sans tag porte la version `0.0.0`.
- Icône d'application `.ico` embarquée pour l'installateur Windows.
- Octogit signale une nouvelle version stable dans un bandeau (« Octogit 1.3.0 is available. », `Open release page`, fermeture ×), au lancement puis toutes les 24 h, sans rien télécharger ni installer ; en cas d'échec de vérification, rien ne s'affiche.
- « What's new » dans le bandeau de mise à jour ouvre les changelogs (rendus en Markdown) des versions stables publiées depuis l'installée, de la plus récente à la plus ancienne ; un lien du changelog s'ouvre dans le navigateur du système.
