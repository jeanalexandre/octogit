#!/bin/sh
# Dépôt pour Discard this file sur le groupe Staged. Usage : discard.sh <dossier>
# Un commit « Add files » (git/command.rs, src/a.ts, gone.txt, keep.txt : 10 lignes chacun), puis :
# - git/command.rs : ligne 2 changée et indexée (« C02 staged »), puis ligne 9 changée non indexée (« C09 edited ») ;
# - lib/Toast.svelte : ajouté à l'index, absent de HEAD ;
# - src/a.ts → src/b.ts : déplacé par `git mv` (une ligne « Renamed » dans Staged) ;
# - gone.txt : supprimé du disque puis indexé (− « Deleted » dans Staged) ;
# - keep.txt : modifié non indexé (« K05 edited ») ;
# - lib/ProfileBadge.svelte : non suivi.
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

mkdir -p "$repo/git" "$repo/src" "$repo/lib"
numbered c > "$repo/git/command.rs"
numbered a > "$repo/src/a.ts"
numbered g > "$repo/gone.txt"
numbered k > "$repo/keep.txt"
git -C "$repo" add .
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-10T09:00:00Z \
GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-10T09:00:00Z \
  git -C "$repo" commit -q -m "Add files"

change git/command.rs 2 "C02 staged"
git -C "$repo" add git/command.rs
change git/command.rs 9 "C09 edited"
printf '<p>toast</p>\n' > "$repo/lib/Toast.svelte"
git -C "$repo" add lib/Toast.svelte
git -C "$repo" mv src/a.ts src/b.ts
git -C "$repo" rm -q gone.txt
change keep.txt 5 "K05 edited"
printf '<p>badge</p>\n' > "$repo/lib/ProfileBadge.svelte"
