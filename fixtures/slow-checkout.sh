#!/bin/sh
# Checkout lent sans gros dépôt : `feature` courante, propre, 12 fichiers modifiés et 12 ajoutés par rapport à
# `main` ; un filtre `smudge` attend 0,1 s par fichier écrit (`.git/info/attributes`, non suivi), donc un
# `git switch` entre les deux branches dure plus de 2 s, pendant lesquelles l'arbre est réécrit fichier par
# fichier sous l'ancien index. `shared.txt` est identique sur les deux branches. Usage : slow-checkout.sh <dossier>
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
commit "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"
printf 'shared\n' > "$1/shared.txt"
for n in 01 02 03 04 05 06 07 08 09 10 11 12; do
  printf 'main %s\n' "$n" > "$1/tracked-$n.txt"
done
git -C "$1" add .
GIT_AUTHOR_DATE="2024-01-11T11:00:00Z" GIT_COMMITTER_DATE="2024-01-11T11:00:00Z" \
  git -C "$1" commit -q -m "Add tracked files"
git -C "$1" switch -q -c feature
for n in 01 02 03 04 05 06 07 08 09 10 11 12; do
  printf 'feature branch content %s\n' "$n" > "$1/tracked-$n.txt"
  printf 'added %s\n' "$n" > "$1/added-$n.txt"
done
git -C "$1" add .
GIT_AUTHOR_DATE="2024-01-12T12:00:00Z" GIT_COMMITTER_DATE="2024-01-12T12:00:00Z" \
  git -C "$1" commit -q -m "Rewrite and add files"
git -C "$1" config filter.slow.smudge "sleep 0.1; cat"
printf '*.txt filter=slow\n' > "$1/.git/info/attributes"
