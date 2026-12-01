#!/bin/sh
# Dépôt à trois lanes sans merge, avec des changements non commités. Usage : wip-lanes.sh <dossier>
# Trois branches issues de « Initial commit » : `main` (« Work main », lane 1), `a` (« Work a », lane 2) et `b`
# (« Work b », lane 3), dans cet ordre du plus récent au plus ancien. HEAD est sur `a`, avec `file.txt`
# modifié : la lane du WIP s'insère entre celle de `main` et celle de `a`, sans qu'aucune lane ne passe entre
# la ligne WIP et « Work a ».
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
commit "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"
git -C "$1" checkout -q -b b
commit "$1" "Work b" "Bob Durand" "bob@example.com" "2024-01-12T09:00:00Z"
git -C "$1" checkout -q -b a main
commit "$1" "Work a" "Alice Martin" "alice@example.com" "2024-01-13T09:00:00Z"
git -C "$1" checkout -q main
commit "$1" "Work main" "Alice Martin" "alice@example.com" "2024-01-14T09:00:00Z"
git -C "$1" checkout -q a
printf 'edited\n' >> "$1/file.txt"
