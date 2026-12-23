#!/bin/bash
# keep-pictures.sh DIR BRANCH: put DIR (tools/browser-play.mjs's pictures) in the `pictures` branch as that branch's folder, in place of the last ones.
# The branch is one commit with no history, replaced each time. Folders of branches that are gone go with it. Run by .github/workflows/play.yml.
set -euo pipefail
from=$(realpath "$1") folder=${2//\//-}
[ -f "$from/README.md" ] || { echo "no pictures in $1"; exit 0; }
git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
work=$(mktemp -d)
for try in 1 2 3 4 5; do
  old=$(git ls-remote origin refs/heads/pictures | cut -f1)
  rm -rf "$work"; mkdir "$work"
  if [ -n "$old" ]; then git fetch -q --depth 1 origin "$old"; git archive "$old" | tar -x -C "$work"; fi
  live=$(git ls-remote --heads origin | sed 's#.*refs/heads/##; s#/#-#g')
  for d in "$work"/*/; do [ -d "$d" ] && { grep -qxF "$(basename "$d")" <<<"$live" || rm -rf "$d"; }; done
  rm -rf "${work:?}/$folder"; cp -r "$from" "$work/$folder"
  { echo "The newest pictures of each branch, played in a browser by GitHub (tools/browser-play.mjs). Replaced on every push."; echo; for d in "$work"/*/; do n=$(basename "$d"); echo "- [$n]($n/README.md)"; done; } > "$work/README.md"
  tree=$(export GIT_INDEX_FILE="$work.index"; rm -f "$GIT_INDEX_FILE"; git --work-tree="$work" add -A -f . && git write-tree)
  new=$(git commit-tree "$tree" -m "Pictures of $2")
  if git push -q --force-with-lease="refs/heads/pictures:$old" origin "$new:refs/heads/pictures"; then echo "kept in pictures/$folder"; exit 0; fi
  sleep $((try * 3))   # another branch's pictures went in first
done
echo "could not keep the pictures"; exit 1
