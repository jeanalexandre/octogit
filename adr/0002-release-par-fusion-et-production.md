# ADR 0002 : pre-release à la fusion, stable au push sur `production`

- Date : 29/12/2026
- Statut : validé par l'humain
- Remplace : le déclenchement par tag de l'ADR 0001

## Contexte

Publier demandait trois gestes manuels : éditer `CHANGELOG.md`, pousser un tag, décocher « Set as a pre-release ». La factory livre un projet en avançant `production` jusqu'à `main`, sans tag ni release. `main` n'accepte que des PR dont le check `ci` est vert.

## Décision

- `pnpm release:prepare` calcule la version d'après les commits et ouvre la PR qui l'inscrit dans `CHANGELOG.md`. Il se lance depuis GitHub (`prepare-release.yml`) ou en local.
- Depuis GitHub, la PR est ouverte avec le jeton d'une GitHub App dédiée et fusionnée par auto-merge quand la CI est verte. L'humain ne la fusionne plus.
- Si `main` avance avant la fusion, `update-release.yml` refait la PR depuis `main`, numéro et changelog compris. Fusionner `main` dans la branche créerait un conflit dans `CHANGELOG.md`.
- Un push sur `main` publie en pre-release la dernière version de `CHANGELOG.md` si elle n'a pas de tag.
- Un push sur `production` passe en stable la plus haute pre-release qu'il contient, sans reconstruire : les installateurs livrés sont ceux qui ont été testés.

## Conséquences

- Un tag ou une release créés avec `GITHUB_TOKEN` ne lancent aucun autre workflow : construction, tag et pre-release restent dans `release.yml`, et `promotion.yml` appelle `conservation.yml`.
- La PR de version ne passe pas par `GITHUB_TOKEN` : la CI ne s'y lancerait pas, et sa fusion ne déclencherait pas `release.yml`.
- La clé de l'App peut écrire dans le dépôt : elle reste dans un environnement limité à `main`.
- Pousser un tag à la main ne publie plus rien.
- Une version défectueuse se retire en supprimant sa release et en gardant son tag. Repassée en pre-release, elle serait promue de nouveau.
- `production` peut contenir des commits plus récents que la version livrée.
