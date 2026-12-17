#!/usr/bin/env bash
# Fails when the reference Argon2 code that the iOS backup copies may need an update
# (docs/decisions/0062-ios-argon2id.md): when the default branch of its repository has moved past
# the commit of scripts/argon2.sh, when GitHub lists a security advisory for the repository, or
# when OSV lists a vulnerability for that commit. An advisory or a vulnerability whose id is in
# ARGON2_READ_ADVISORIES was already read. Run every week by .github/workflows/argon2.yml, with gh,
# curl and jq. Exits with 1 when there is something to do, 2 when the sources cannot be read.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# CI runs shellcheck on each script alone, which does not follow it.
# shellcheck disable=SC1091
source "$root/scripts/argon2.sh"

cannot_read() {
  echo "$1" >&2
  exit 2
}

repository=repos/$ARGON2_REPOSITORY
branch=$(gh api "$repository" --jq .default_branch) || cannot_read "Cannot read $ARGON2_REPOSITORY."
head=$(gh api "$repository/commits/$branch" --jq .sha) ||
  cannot_read "Cannot read the branch $branch of $ARGON2_REPOSITORY."
[[ $head =~ ^[0-9a-f]{40}$ ]] || cannot_read "The branch $branch of $ARGON2_REPOSITORY has no commit."
advisories=$(gh api --paginate "$repository/security-advisories" --jq '.[].ghsa_id') ||
  cannot_read "Cannot read the security advisories of $ARGON2_REPOSITORY."
osv=$(curl -fsS --retry 3 -X POST -H 'Content-Type: application/json' \
  -d "{\"commit\": \"$ARGON2_COMMIT\"}" https://api.osv.dev/v1/query) ||
  cannot_read "Cannot read OSV for $ARGON2_COMMIT."
# OSV answers {} when it lists nothing.
jq -e 'type == "object" and ((.vulns // []) | type == "array")' <<<"$osv" >/dev/null 2>&1 ||
  cannot_read "OSV gave no list of vulnerabilities for $ARGON2_COMMIT."
vulnerabilities=$(jq -r '(.vulns // [])[].id' <<<"$osv")

read -r -a known <<<"$ARGON2_READ_ADVISORIES"
unread() {
  local id
  while read -r id; do
    [[ -z $id || " ${known[*]} " == *" $id "* ]] || echo "$id"
  done <<<"$1"
}

failed=0
if [[ $head != "$ARGON2_COMMIT" ]]; then
  echo "$ARGON2_REPOSITORY has moved: $branch is at $head, and flust copies $ARGON2_COMMIT. Read https://github.com/$ARGON2_REPOSITORY/compare/$ARGON2_COMMIT...$head, then update as docs/development/release.md#argon2id-on-ios describes." >&2
  failed=1
fi
new_advisories=$(unread "$advisories")
if [[ -n $new_advisories ]]; then
  echo "GitHub lists security advisories for $ARGON2_REPOSITORY: $(tr '\n' ' ' <<<"$new_advisories")(https://github.com/$ARGON2_REPOSITORY/security/advisories)." >&2
  failed=1
fi
new_vulnerabilities=$(unread "$vulnerabilities")
if [[ -n $new_vulnerabilities ]]; then
  echo "OSV lists vulnerabilities for $ARGON2_COMMIT: $(tr '\n' ' ' <<<"$new_vulnerabilities")(https://osv.dev/list?q=$ARGON2_COMMIT)." >&2
  failed=1
fi
[[ $failed -eq 0 ]] || exit 1
echo "$ARGON2_REPOSITORY: $branch is at the copied $ARGON2_COMMIT, with no advisory or vulnerability listed."
