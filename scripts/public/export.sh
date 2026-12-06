#!/usr/bin/env bash
# Writes the public copy of the committed tree (HEAD) into $1, minus scripts/public/exclude.txt.
# Usage: scripts/public/export.sh <empty-or-new-dir>
set -euo pipefail
out=${1:?usage: export.sh <dir>}
root=$(git rev-parse --show-toplevel)
mkdir -p "$out"
args=()
while IFS= read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  args+=(":(exclude)$line")
done < "$root/scripts/public/exclude.txt"
git -C "$root" archive --format=tar HEAD -- . "${args[@]}" | tar -x -C "$out"
echo "Exported $(find "$out" -type f | wc -l) files to $out"
