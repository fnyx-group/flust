#!/usr/bin/env bash
# Checks the format of the iOS backup without a phone: builds the Swift files of the format and the
# cipher of modules/flust-backup/ios, which import nothing of Expo or UIKit, with
# modules/flust-backup/check/backup_check.swift, flust's Argon2id function and the reference code
# copied into modules/flust-backup/ios/argon2, as the iOS pod does, then runs them against the
# vectors of test/fixtures/backup-format.tsv and the refusals of the Android tests
# (docs/decisions/0054-encrypted-backup.md). It needs CryptoKit, so it runs on macOS only: the
# ios-build job of the native builds runs it.
#
# Usage: scripts/backup-ios-check.sh
# SWIFTC and CC name the compilers, swiftc and cc by default. Exits with 1 when a check fails, 2
# when it cannot build.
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
swiftc=${SWIFTC:-swiftc}
cc=${CC:-cc}
command -v "$swiftc" >/dev/null || fail "No Swift compiler: run it on a Mac with Xcode, or set SWIFTC."
command -v "$cc" >/dev/null || fail "No C compiler: install one, or set CC."
module=$root/modules/flust-backup
copy=$module/ios/argon2

# The files of the pod that hold the format, the cipher and the call to Argon2id. The module file,
# which needs Expo, is left out.
swift_files=(BackupFormat.swift Argon2id.swift Argon2idNative.swift BackupCipher.swift)

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# As in scripts/argon2-ios-check.sh: the defines of FlustBackup.podspec, upstream's warnings for its
# copy, and every warning for flust's function.
common=(-std=c99 -O2 -DARGON2_NO_THREADS=1 -I"$copy/include")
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
objects+=("$work/flust-argon2id.o")

sources=()
for file in "${swift_files[@]}"; do
  sources+=("$module/ios/$file")
done
sources+=("$module/check/backup_check.swift")
# The Swift version of the podspec. The pod's public header gives Swift flust_argon2id, as in the
# app.
"$swiftc" -swift-version 5 -O -warnings-as-errors -parse-as-library \
  -import-objc-header "$module/ios/argon2id.h" \
  "${sources[@]}" "${objects[@]}" -o "$work/backup_check" ||
  fail "Cannot build the Swift of the backup format."

echo "Backup format of iOS, built with $("$swiftc" --version 2>&1 | head -n 1)"
"$work/backup_check" <"$root/test/fixtures/backup-format.tsv" || exit 1
