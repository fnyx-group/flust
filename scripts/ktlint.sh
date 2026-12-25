#!/usr/bin/env bash
# Lints the Kotlin sources and Gradle Kotlin scripts of modules/, plugins/ and patches/ with ktlint,
# under the rules of .editorconfig. The kotlin job of .github/workflows/ci.yml runs it. Dependabot does
# not update ktlint: change the version and the hash together, the hash taken from the release
# page.
#
#   scripts/ktlint.sh --download <dir>   downloads the pinned jar into <dir>, checks it, prints its path
#   KTLINT=<jar> scripts/ktlint.sh       lints; extra arguments go to ktlint, such as --format
set -euo pipefail

KTLINT_VERSION=1.8.0
KTLINT_SHA256=a3fd620207d5c40da6ca789b95e7f823c54e854b7fade7f613e91096a3706d75

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

if [[ ${1:-} == --download ]]; then
  if [[ $# -ne 2 ]]; then
    echo "Usage: $0 --download <dir>" >&2
    exit 2
  fi
  jar="$2/ktlint-$KTLINT_VERSION.jar"
  curl -fsSL --retry 3 -o "$jar" "https://github.com/ktlint/ktlint/releases/download/$KTLINT_VERSION/ktlint"
  echo "$KTLINT_SHA256  $jar" | sha256sum --check --strict --quiet
  echo "$jar"
  exit 0
fi

if [[ -z ${KTLINT:-} || ! -f $KTLINT ]]; then
  echo "ktlint not found: set KTLINT to the ktlint $KTLINT_VERSION jar, or get it with $0 --download <dir>." >&2
  exit 2
fi
actual=$(sha256sum <"$KTLINT" | cut -d ' ' -f 1)
if [[ $actual != "$KTLINT_SHA256" ]]; then
  echo "$KTLINT is not ktlint $KTLINT_VERSION: its SHA-256 is $actual, not $KTLINT_SHA256." >&2
  exit 2
fi

cd "$root"
java -jar "$KTLINT" --relative "$@" \
  'modules/**/*.kt' 'modules/**/*.kts' 'plugins/**/*.kt' 'plugins/**/*.kts' \
  'patches/**/*.kt' 'patches/**/*.kts' '!**/build/**'
