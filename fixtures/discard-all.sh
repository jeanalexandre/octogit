#!/bin/sh
# Dépôt pour Discard all. Usage : discard-all.sh <dossier>
# Un commit « Add files » (git/command.rs, git/other.rs, keep.txt : 10 lignes chacun, plus .gitignore qui ignore *.log), puis :
# - git/command.rs : ligne 2 changée et indexée (« C02 staged »), puis ligne 9 changée non indexée (« C09 edited ») ;
# - git/other.rs : ligne 3 changée et indexée (« O03 staged ») ;
# - keep.txt : modifié non indexé (« K05 edited ») ;
# - lib/ProfileBadge.svelte : non suivi ;
# - build.log : ignoré par .gitignore, contenu « ignored ».
# Décompte attendu : 2 staged, 1 unstaged et 1 untracked files.
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
repo=$1

numbered() {
  n=1
  while [ "$n" -le 10 ]; do
    printf '%s%02d\n' "$1" "$n"
    n=$((n + 1))
  done
}

# change <fichier> <ligne> <texte> : remplace la ligne donnée.
change() {
  awk -v n="$2" -v t="$3" 'NR == n { print t; next } { print }' "$repo/$1" > "$repo/$1.tmp"
  mv "$repo/$1.tmp" "$repo/$1"
}

mkdir -p "$repo/git" "$repo/lib"
numbered c > "$repo/git/command.rs"
numbered o > "$repo/git/other.rs"
numbered k > "$repo/keep.txt"
printf '*.log\n' > "$repo/.gitignore"
git -C "$repo" add .
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-10T09:00:00Z \
GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-10T09:00:00Z \
  git -C "$repo" commit -q -m "Add files"

change git/command.rs 2 "C02 staged"
git -C "$repo" add git/command.rs
change git/command.rs 9 "C09 edited"
change git/other.rs 3 "O03 staged"
git -C "$repo" add git/other.rs
change keep.txt 5 "K05 edited"
printf '<p>badge</p>\n' > "$repo/lib/ProfileBadge.svelte"
printf 'ignored\n' > "$repo/build.log"
