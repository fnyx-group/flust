#!/usr/bin/env bash
# Fails when OpenSSL has a newer release of the branch that scripts/openssl.sh pins, or when the date
# to choose the next branch has come (docs/decisions/0058-openssl-build.md). Run every week by
# .github/workflows/openssl.yml, with gh. Exits with 1 when there is something to do, 2 when the
# releases cannot be read.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# CI runs shellcheck on each script alone, which does not follow it.
# shellcheck disable=SC1091
source "$root/scripts/openssl.sh"

branch=${OPENSSL_VERSION%.*}
tags=$(gh api --paginate "repos/openssl/openssl/git/matching-refs/tags/openssl-$branch." --jq '.[].ref') || {
  echo "Cannot read the releases of OpenSSL $branch." >&2
  exit 2
}
# Pre-releases, such as openssl-3.5.0-beta1, are left out.
newest=$(sed -nE "s#^refs/tags/openssl-(${branch//./\\.}\\.[0-9]+)\$#\\1#p" <<<"$tags" | sort -V | tail -n 1)
if [[ -z $newest || $(printf '%s\n' "$newest" "$OPENSSL_VERSION" | sort -V | tail -n 1) != "$newest" ]]; then
  echo "The releases of OpenSSL $branch do not include the pinned $OPENSSL_VERSION (newest: ${newest:-none})." >&2
  exit 2
fi

failed=0
if [[ $newest != "$OPENSSL_VERSION" ]]; then
  echo "OpenSSL $newest is out, and flust ships $OPENSSL_VERSION. Read https://openssl-library.org/news/vulnerabilities-$branch/, then update as docs/development/release.md#openssl describes." >&2
  failed=1
fi
if [[ ! $(date -u +%F) < $OPENSSL_REPLACE_BY ]]; then
  echo "The date to choose what replaces OpenSSL $branch has come: $OPENSSL_REPLACE_BY (docs/decisions/0058-openssl-build.md)." >&2
  failed=1
fi
[[ $failed -eq 0 ]] || exit 1
echo "OpenSSL $OPENSSL_VERSION is the newest $branch."
