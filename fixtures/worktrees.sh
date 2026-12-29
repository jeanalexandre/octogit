#!/bin/sh
# Dépôt avec des worktrees liés. Usage : worktrees.sh <dossier> (crée <dossier>-origin.git et <dossier>-slots/)
# Part de branches.sh (main courante, feature/profiles, un merge, origin --bare), puis dans <dossier>-slots/ :
# - slot-1 : feature/profiles, suit origin/feature/profiles, en avance de 1 (« Slot work ») ;
# - slot-2 : HEAD détachée sur « Detached work », que ne porte aucune ref ;
# - slot-10 : chore/ten, sur le même commit que main.
set -e
. "$(dirname "$0")/lib.sh"
"$(dirname "$0")/branches.sh" "$1"
slots=$1-slots

git -C "$1" branch -q --set-upstream-to=origin/main main
git -C "$1" branch -q --set-upstream-to=origin/feature/profiles feature/profiles
git -C "$1" worktree add -q "$slots/slot-1" feature/profiles
commit "$slots/slot-1" "Slot work" "Alice Martin" "alice@example.com" "2024-01-16T09:00:00Z"
git -C "$1" worktree add -q --detach "$slots/slot-2" main~1
commit "$slots/slot-2" "Detached work" "Alice Martin" "alice@example.com" "2024-01-17T09:00:00Z"
git -C "$1" worktree add -q -b chore/ten "$slots/slot-10" main
