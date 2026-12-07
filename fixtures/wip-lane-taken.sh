#!/bin/sh
# Dépôt où une branche occupe la lane de la courante au-dessus de son dernier commit, avec des changements non
# commités. Usage : wip-lane-taken.sh <dossier>
# Du plus récent au plus ancien : « Work main » (`main`, lane 1), « Work b » (`b`, lane 2), « Work c2 » et « Work c1 »
# (`c`, branche orpheline) puis « Work a » (`a`, HEAD), enfin « Initial commit ». Sans WIP, `c` et `a` occupent la
# troisième lane. Avec le WIP, la lane de `a` (la troisième) est réservée : `c` passe sur la quatrième, à droite de
# toutes les autres lanes, et `main`, `b` et `a` ne bougent pas. `file.txt` est modifié (HEAD sur `a`).
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
commit "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"
git -C "$1" checkout -q -b a
commit "$1" "Work a" "Alice Martin" "alice@example.com" "2024-01-12T09:00:00Z"
git -C "$1" checkout -q --orphan c
commit "$1" "Work c1" "Carol Petit" "carol@example.com" "2024-01-14T09:00:00Z"
commit "$1" "Work c2" "Carol Petit" "carol@example.com" "2024-01-15T09:00:00Z"
git -C "$1" checkout -q main
git -C "$1" checkout -q -b b
commit "$1" "Work b" "Bob Durand" "bob@example.com" "2024-01-16T09:00:00Z"
git -C "$1" checkout -q main
commit "$1" "Work main" "Alice Martin" "alice@example.com" "2024-01-17T09:00:00Z"
git -C "$1" checkout -q a
printf 'edited\n' >> "$1/file.txt"
