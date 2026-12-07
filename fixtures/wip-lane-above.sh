#!/bin/sh
# Dépôt où une branche descend du dernier commit de la courante, au-dessus de lui, avec des changements non
# commités. Usage : wip-lane-above.sh <dossier>
# Du plus récent au plus ancien : « Work x » (`x`, enfant de « Work a »), « Work a » (`a`, HEAD), « Initial commit »
# (`main`). Sans WIP, tout est sur la première lane. Avec le WIP, la lane de `a` (la première) reste celle de
# « Work a » et ne porte que le trait au-dessus de lui : `x` passe sur la deuxième lane et rejoint « Work a » par un
# coude. `file.txt` est modifié (HEAD sur `a`).
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
commit "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"
git -C "$1" checkout -q -b a
commit "$1" "Work a" "Alice Martin" "alice@example.com" "2024-01-12T09:00:00Z"
git -C "$1" checkout -q -b x
commit "$1" "Work x" "Bob Durand" "bob@example.com" "2024-01-14T09:00:00Z"
git -C "$1" checkout -q a
printf 'edited\n' >> "$1/file.txt"
