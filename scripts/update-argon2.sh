#!/usr/bin/env bash
# Copies the files of scripts/argon2.sh from a commit of the reference Argon2 code into
# modules/flust-backup/ios/argon2, unchanged, then writes their SHA-256 to
# modules/flust-backup/ios/argon2.sha256 and the commit to scripts/argon2.sh
# (docs/decisions/0062-ios-argon2id.md). The commit must be on the default branch of the
# repository: GitHub also serves the commits of its forks at the raw URLs of the repository. The
# files come from GitHub's raw URLs of that commit. The copy is replaced only once every file of
# the list has arrived, and nothing else is in it. Review the change, then run
# scripts/argon2-ios-check.sh.
#
# Usage: scripts/update-argon2.sh <commit>
# The commit is the full 40 hexadecimal digits. Needs gh and curl. Exits with 2 when the commit is
# not on the default branch or the files cannot be fetched.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# CI runs shellcheck on each script alone, which does not follow it.
# shellcheck disable=SC1091
source "$root/scripts/argon2.sh"

fail() {
  echo "$1" >&2
  exit 2
}

[[ $# -eq 1 && $1 =~ ^[0-9a-f]{40}$ ]] || fail "Usage: $0 <commit>, the full 40 hexadecimal digits."
commit=$1
copy=$root/modules/flust-backup/ios/argon2
read -r -a files <<<"$ARGON2_FILES"

# identical: the commit is the head of the branch; ahead: the branch has moved past it.
branch=$(gh api "repos/$ARGON2_REPOSITORY" --jq .default_branch) ||
  fail "Cannot read $ARGON2_REPOSITORY."
status=$(gh api "repos/$ARGON2_REPOSITORY/compare/$commit...$branch" --jq .status) ||
  fail "Cannot compare $commit with the branch $branch of $ARGON2_REPOSITORY."
[[ $status == identical || $status == ahead ]] ||
  fail "$commit is not on the branch $branch of $ARGON2_REPOSITORY (compared: $status): it may come from a fork."

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
fetched=$work/argon2
for file in "${files[@]}"; do
  mkdir -p "$fetched/$(dirname "$file")"
  curl -fsSL --retry 3 -o "$fetched/$file" \
    "https://raw.githubusercontent.com/$ARGON2_REPOSITORY/$commit/$file" ||
    fail "Cannot fetch $file at $commit."
  [[ -s $fetched/$file ]] || fail "$file is empty at $commit."
done

expected=$(printf '%s\n' "${files[@]}" | sort)
got=$(cd "$fetched" && find . -type f | sed 's#^\./##' | sort)
[[ $got == "$expected" ]] || fail "The files fetched are not the list of scripts/argon2.sh."

sums=$(cd "$fetched" && sha256sum -- "${files[@]}")
rm -rf "$copy"
mv "$fetched" "$copy"
printf '%s\n' "$sums" >"$root/modules/flust-backup/ios/argon2.sha256"
sed -i.bak -E "s/^ARGON2_COMMIT=.*/ARGON2_COMMIT=$commit/" "$root/scripts/argon2.sh"
rm "$root/scripts/argon2.sh.bak"
echo "Copied ${#files[@]} files of $ARGON2_REPOSITORY at $commit. Review the change, then run scripts/argon2-ios-check.sh."
