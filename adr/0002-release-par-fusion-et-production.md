# ADR 0002 : pre-release à la fusion, stable au push sur `production`

- Date : 29/12/2026
- Statut : validé par l'humain
- Remplace : le déclenchement par tag de l'ADR 0001

## Contexte

Publier demandait trois gestes manuels : éditer `CHANGELOG.md`, pousser un tag, décocher « Set as a pre-release ». La factory livre un projet en avançant `production` jusqu'à `main`, sans tag ni release. `main` n'accepte que des PR dont le check `ci` est vert.

## Décision

- `pnpm release:prepare` calcule la version d'après les commits et ouvre la PR qui l'inscrit dans `CHANGELOG.md`. Il se lance en local : GitHub Actions n'a pas le droit d'ouvrir une PR sur ce dépôt.
- Un push sur `main` publie en pre-release la dernière version de `CHANGELOG.md` si elle n'a pas de tag.
- Un push sur `production` passe en stable la plus haute pre-release qu'il contient, sans reconstruire : les installateurs livrés sont ceux qui ont été testés.

## Conséquences

- Un tag ou une release créés avec `GITHUB_TOKEN` ne lancent aucun autre workflow : construction, tag et pre-release restent dans `release.yml`, et `promotion.yml` appelle `conservation.yml`.
- Pousser un tag à la main ne publie plus rien.
- Une version défectueuse se retire en supprimant sa release et en gardant son tag. Repassée en pre-release, elle serait promue de nouveau.
- `production` peut contenir des commits plus récents que la version livrée.
