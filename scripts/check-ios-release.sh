#!/usr/bin/env bash
# Fails when an iOS build registers a URL scheme: a CFBundleURLTypes entry in the Info.plist of the
# built app (docs/decisions/0035-no-url-scheme-in-production.md), or does not declare its
# encryption with ITSAppUsesNonExemptEncryption set to true (docs/development/release.md#encryption-export),
# or ships the resources of the development client (docs/decisions/0044-production-modules.md),
# or test code: a test bundle, XCTest, or a binary linked to it (docs/decisions/0063-ios-unit-tests.md).
# scripts/check-ios-pods.sh checks the rest of the development modules, which have no resources.
# Runs on macOS, where plutil and otool are. Exits with 1 when the build fails a check, 2 when it
# cannot be checked.
# Usage: scripts/check-ios-release.sh <flust.app>
set -euo pipefail

cannot_check() {
  echo "$1" >&2
  exit 2
}

[[ $# -eq 1 && -d $1 ]] || cannot_check "Usage: $0 <flust.app>"
plist=$1/Info.plist
[[ -f $plist ]] || cannot_check "No Info.plist in $1"
command -v plutil >/dev/null || cannot_check "plutil not found: run this on macOS."
command -v otool >/dev/null || cannot_check "otool not found: run this on macOS with Xcode."
plutil -lint "$plist" >/dev/null || cannot_check "Cannot read $plist"

if url_types=$(plutil -extract CFBundleURLTypes json -o - "$plist" 2>/dev/null); then
  echo "$1 registers URL schemes, which let any web page detect or open flust:" >&2
  echo "  $url_types" >&2
  exit 1
fi

encryption=$(plutil -extract ITSAppUsesNonExemptEncryption raw -o - "$plist" 2>/dev/null || true)
if [[ $encryption != true ]]; then
  echo "$1 does not set ITSAppUsesNonExemptEncryption to true, as its SQLCipher database needs (found: ${encryption:-nothing})." >&2
  exit 1
fi

for bundle in EXDevLauncher.bundle EXDevMenu.bundle; do
  if [[ -e $1/$bundle ]]; then
    echo "$1 ships $bundle, the resources of the development client." >&2
    exit 1
  fi
done

tests=$(find "$1" \( -name '*.xctest' -o -name 'XCTest*.framework' -o -name 'libXCTest*.dylib' \) -print)
if [[ -n $tests ]]; then
  echo "$1 ships test code:" >&2
  echo "$tests" >&2
  exit 1
fi
executable=$(plutil -extract CFBundleExecutable raw -o - "$plist" 2>/dev/null) ||
  cannot_check "No CFBundleExecutable in $plist"
binaries=("$1/$executable")
for framework in "$1"/Frameworks/*.framework; do
  if [[ -e $framework ]]; then binaries+=("$framework/$(basename "$framework" .framework)"); fi
done
for library in "$1"/Frameworks/*.dylib; do
  if [[ -e $library ]]; then binaries+=("$library"); fi
done
for binary in "${binaries[@]}"; do
  links=$(otool -L "$binary") || cannot_check "Cannot read the libraries of $binary"
  if grep -q XCTest <<<"$links"; then
    echo "$binary links XCTest, which only the tests use." >&2
    exit 1
  fi
done

echo "$1: no URL scheme, encryption declared, no development client, no test code."
