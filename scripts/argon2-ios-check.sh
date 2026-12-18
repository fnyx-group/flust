#!/usr/bin/env bash
# Checks the Argon2id of the iOS backup without a phone: builds the reference code copied into
# modules/flust-backup/ios/argon2, flust's function of modules/flust-backup/ios/argon2id.c and
# modules/flust-backup/check/argon2id_check.c with the host C compiler, as the iOS pod does, on one
# thread, then runs the test vectors and times the derivation of a backup key
# (docs/decisions/0062-ios-argon2id.md). The copy must have the SHA-256 of
# modules/flust-backup/ios/argon2.sha256. CI runs it in the checks job, on Linux; it runs on macOS
# too.
#
# Usage: scripts/argon2-ios-check.sh
# CC names the compiler, cc by default. Exits with 1 when a vector fails, 2 when it cannot build.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# CI runs shellcheck on each script alone, which does not follow it.
# shellcheck disable=SC1091
source "$root/scripts/argon2.sh"

fail() {
  echo "$1" >&2
  exit 2
}

[[ $# -eq 0 ]] || fail "Usage: $0"
cc=${CC:-cc}
command -v "$cc" >/dev/null || fail "No C compiler: install one, or set CC."
module=$root/modules/flust-backup
copy=$module/ios/argon2

if command -v sha256sum >/dev/null; then
  sums=(sha256sum --check --strict --quiet)
else
  sums=(shasum -a 256 --check --strict --quiet)
fi
(cd "$copy" && "${sums[@]}" "$module/ios/argon2.sha256") ||
  fail "$copy differs from modules/flust-backup/ios/argon2.sha256: run scripts/update-argon2.sh."

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Both with the defines of FlustBackup.podspec. clock_gettime is POSIX, not C99.
common=(-std=c99 -O2 -D_POSIX_C_SOURCE=200809L -DARGON2_NO_THREADS=1 -I"$copy/include")
# The flags of upstream's own CI, which leaves the type limits out: its code is not changed here.
upstream=("${common[@]}" -Wall -Wextra -Wno-type-limits -Werror)
flust=("${common[@]}" -Wall -Wextra -Werror)

objects=()
read -r -a files <<<"$ARGON2_FILES"
for file in "${files[@]}"; do
  [[ $file == *.c ]] || continue
  object=$work/$(basename "$file" .c).o
  "$cc" "${upstream[@]}" -c "$copy/$file" -o "$object" || fail "Cannot build $file."
  objects+=("$object")
done
"$cc" "${flust[@]}" -c "$module/ios/argon2id.c" -o "$work/flust-argon2id.o" ||
  fail "Cannot build modules/flust-backup/ios/argon2id.c."
"$cc" "${flust[@]}" -DFLUST_ARGON2_REFERENCE -c "$module/check/argon2id_check.c" \
  -o "$work/argon2id_check.o" || fail "Cannot build modules/flust-backup/check/argon2id_check.c."
"$cc" -o "$work/argon2id_check" "$work/argon2id_check.o" "$work/flust-argon2id.o" \
  "${objects[@]}" || fail "Cannot link the check."

echo "Reference Argon2 code of $ARGON2_REPOSITORY at $ARGON2_COMMIT, built with $("$cc" --version | head -n 1)"
"$work/argon2id_check" || exit 1
