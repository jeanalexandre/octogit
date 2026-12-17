#!/bin/sh
# Dépôt prêt pour un merge en conflit dont le premier bloc est loin du haut du fichier. Usage : conflict-merge-long.sh <dossier>
# `develop` et `feature/profiles` (courante) ont divergé depuis « Initial commit » (main). Merger develop dans
# feature/profiles donne : `long.txt` (150 lignes) en conflit sur 3 blocs d'une ligne, aux lignes 40, 90 et 120.
# Le merge n'est pas lancé. Aucun réseau.
set -e
. "$(dirname "$0")/lib.sh"

# save <dossier> <message> <nom> <email> <date ISO> : commit de tous les changements
save() {
  git -C "$1" add -A
  GIT_AUTHOR_NAME=$3 GIT_AUTHOR_EMAIL=$4 GIT_AUTHOR_DATE=$5 \
  GIT_COMMITTER_NAME=$3 GIT_COMMITTER_EMAIL=$4 GIT_COMMITTER_DATE=$5 \
    git -C "$1" commit -q -m "$2"
}

init_repo "$1"
seq 1 150 | sed 's/^/line /' > "$1/long.txt"
save "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"

git -C "$1" checkout -q -b develop
sed -e '40s/.*/develop 40/' -e '90s/.*/develop 90/' -e '120s/.*/develop 120/' "$1/long.txt" > "$1/long.tmp"
mv "$1/long.tmp" "$1/long.txt"
save "$1" "Develop long" "Bob Durand" "bob@example.com" "2024-01-11T10:00:00Z"

git -C "$1" checkout -q main
git -C "$1" checkout -q -b feature/profiles
sed -e '40s/.*/profiles 40/' -e '90s/.*/profiles 90/' -e '120s/.*/profiles 120/' "$1/long.txt" > "$1/long.tmp"
mv "$1/long.tmp" "$1/long.txt"
save "$1" "Profiles long" "Alice Martin" "alice@example.com" "2024-01-12T10:00:00Z"
