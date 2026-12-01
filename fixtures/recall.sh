#!/bin/sh
# Dépôt pour le rappel de la branche d'une ligne. Usage : recall.sh <dossier> (crée aussi <dossier>-origin.git)
# Part de branches.sh : « Main work » (premier parent du merge, sans étiquette) mène à `main` en remontant ;
# Puis deux commits « Scratch one » et « Scratch two » sans aucune branche : seul le dernier porte un tag,
# « Scratch one » n'atteint donc aucune branche.
set -e
. "$(dirname "$0")/lib.sh"
sh "$(dirname "$0")/branches.sh" "$1"
repo=$1

git -C "$repo" checkout -q --detach main
commit "$repo" "Scratch one" "Alice Martin" "alice@example.com" "2024-01-20T09:00:00Z"
commit "$repo" "Scratch two" "Alice Martin" "alice@example.com" "2024-01-21T09:00:00Z"
git -C "$repo" tag scratch

# `feature/profiles` avance d'un commit et sa distante n'est plus suivie : « Add profiles » perd ses étiquettes
# (supprimée aussi dans `origin`, que l'application interroge) et sa lane mène à `feature/profiles`, une branche
# locale qui n'est pas la courante.
git -C "$repo" checkout -q feature/profiles
commit "$repo" "Profiles tip" "Alice Martin" "alice@example.com" "2024-01-22T09:00:00Z"
git -C "$repo" update-ref -d refs/remotes/origin/feature/profiles
git -C "$repo-origin.git" update-ref -d refs/heads/feature/profiles
git -C "$repo" checkout -q main
