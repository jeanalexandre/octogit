#!/bin/sh
# Dépôt dont une autre lane croise le trait du nœud WIP. Usage : wip-crossing.sh <dossier>
# « Merge a and b » (merge octopus, sur main) a pour parents « Main work », « Work a » et « Work b » :
# HEAD est « Work a » (branche a), avec un fichier modifié non commité. Le trait WIP descend jusqu'à
# « Work a » en traversant la ligne du merge, d'où part aussi le tronçon vers la lane de « Work b ».
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
commit "$1" "Initial commit" "Alice Martin" "alice@example.com" "2024-01-10T10:00:00Z"
git -C "$1" checkout -q -b a
printf 'a\n' > "$1/a.txt"
git -C "$1" add a.txt
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-11T09:00:00Z \
  GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-11T09:00:00Z \
    git -C "$1" commit -q -m "Work a"
git -C "$1" checkout -q -b b main
printf 'b\n' > "$1/b.txt"
git -C "$1" add b.txt
GIT_AUTHOR_NAME="Bob Durand" GIT_AUTHOR_EMAIL=bob@example.com GIT_AUTHOR_DATE=2024-01-12T09:00:00Z \
  GIT_COMMITTER_NAME="Bob Durand" GIT_COMMITTER_EMAIL=bob@example.com GIT_COMMITTER_DATE=2024-01-12T09:00:00Z \
    git -C "$1" commit -q -m "Work b"
git -C "$1" checkout -q main
printf 'main\n' > "$1/main.txt"
git -C "$1" add main.txt
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-13T09:00:00Z \
  GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-13T09:00:00Z \
    git -C "$1" commit -q -m "Main work"
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-14T09:00:00Z \
  GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-14T09:00:00Z \
    git -C "$1" merge -q --no-ff -m "Merge a and b" a b
git -C "$1" checkout -q a
printf 'edited\n' >> "$1/file.txt"
