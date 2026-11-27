#!/bin/sh
# Dépôt pour la détection des renommages. Usage : rename.sh <dossier>
# Fichiers de lignes distinctes (« notes line 01 »…), cinq commits sur main :
# - « Add files » : notes.txt, report.txt (10 lignes), small.txt (3 lignes), side.txt, staged-old.txt, loose.txt ;
# - « Move files » : notes.txt → docs/notes.txt (contenu identique), report.txt → report-v2.txt (ligne 3 changée,
#   plus de 50 % de similarité), small.txt supprimé et tiny.txt ajouté (contenu sans rapport : sous 50 %, pas un renommage) ;
# - branche side : side.txt → side-renamed.txt ; main : « Main change » ; « Merge side » (merge, comparé à main) ;
# - arbre de travail : staged-old.txt → staged-new.txt par `git mv` (renommage indexé) ; loose.txt déplacé en
#   moved/loose.txt sans indexation (reste − et ?).
set -e
. "$(dirname "$0")/lib.sh"
init_repo "$1"
repo=$1

# save <résumé> <date ISO> : commit de tout ce qui est indexé, auteur et committer Alice Martin.
save() {
  GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=$2 \
  GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=$2 \
    git -C "$repo" commit -q --allow-empty -m "$1"
}

# lines <mot> <nombre> : lignes « <mot> line 01 »…
lines() {
  n=1
  while [ "$n" -le "$2" ]; do
    printf '%s line %02d\n' "$1" "$n"
    n=$((n + 1))
  done
}

lines notes 10 > "$repo/notes.txt"
lines report 10 > "$repo/report.txt"
lines small 3 > "$repo/small.txt"
lines side 10 > "$repo/side.txt"
lines staged 10 > "$repo/staged-old.txt"
lines loose 10 > "$repo/loose.txt"
git -C "$repo" add .
save "Add files" 2024-01-10T09:00:00Z

mkdir -p "$repo/docs"
git -C "$repo" mv notes.txt docs/notes.txt
git -C "$repo" mv report.txt report-v2.txt
awk 'NR == 3 { print "report line 03 edited"; next } { print }' "$repo/report-v2.txt" > "$repo/report-v2.tmp"
mv "$repo/report-v2.tmp" "$repo/report-v2.txt"
git -C "$repo" rm -q small.txt
printf 'tiny A\ntiny B\ntiny C\n' > "$repo/tiny.txt"
git -C "$repo" add report-v2.txt tiny.txt
save "Move files" 2024-01-11T09:00:00Z

git -C "$repo" checkout -q -b side
git -C "$repo" mv side.txt side-renamed.txt
save "Rename on side" 2024-01-12T09:00:00Z
git -C "$repo" checkout -q main
printf 'main\n' > "$repo/main.txt"
git -C "$repo" add main.txt
save "Main change" 2024-01-13T09:00:00Z
GIT_AUTHOR_NAME="Alice Martin" GIT_AUTHOR_EMAIL=alice@example.com GIT_AUTHOR_DATE=2024-01-14T09:00:00Z \
GIT_COMMITTER_NAME="Alice Martin" GIT_COMMITTER_EMAIL=alice@example.com GIT_COMMITTER_DATE=2024-01-14T09:00:00Z \
  git -C "$repo" merge -q --no-ff side -m "Merge side"

git -C "$repo" mv staged-old.txt staged-new.txt
mkdir -p "$repo/moved"
mv "$repo/loose.txt" "$repo/moved/loose.txt"
