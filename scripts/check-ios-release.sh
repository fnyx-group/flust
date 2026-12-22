#!/usr/bin/env bash
# Fails when an iOS build registers a URL scheme: a CFBundleURLTypes entry in the Info.plist of the
# built app (docs/decisions/0035-no-url-scheme-in-production.md), or does not declare its
# encryption with ITSAppUsesNonExemptEncryption set to true (docs/development/release.md#encryption-export),
# or ships the resources of the development client (docs/decisions/0044-production-modules.md),
# or test code: a test bundle, XCTest, or a binary linked to it (docs/decisions/0063-ios-unit-tests.md),
# or an extension, or when the prebuilt project it comes from has other entitlements than Family
# Controls, or an extension target (docs/decisions/0057-ios-content-filter.md). The entitlements are
# read in the project, since a build without signing has none: they do not prove Apple's approval.
# scripts/check-ios-pods.sh checks the rest of the development modules, which have no resources.
# Runs on macOS, where plutil and otool are. Exits with 1 when the build fails a check, 2 when it
# cannot be checked.
# Usage: scripts/check-ios-release.sh <flust.app> <prebuilt ios folder>
set -euo pipefail

cannot_check() {
  echo "$1" >&2
  exit 2
}

# Every entitlement of the app, as plutil writes them in JSON. A Jest test keeps it the same as
# app.json.
expected_entitlements='{"com.apple.developer.family-controls":true}'

[[ $# -eq 2 && -d $1 && -d $2 ]] || cannot_check "Usage: $0 <flust.app> <prebuilt ios folder>"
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

extensions=$(find "$1" -name '*.appex' -print)
if [[ -n $extensions ]]; then
  echo "$1 ships an extension, which needs its own identifier and its own approval from Apple:" >&2
  echo "$extensions" >&2
  exit 1
fi

projects=("$2"/*.xcodeproj/project.pbxproj)
[[ ${#projects[@]} -eq 1 && -f ${projects[0]} ]] || cannot_check "Not one Xcode project in $2"
project=${projects[0]}
targets=$(sed -nE 's/^[[:space:]]*productType = "?([^";]*)"?;$/\1/p' "$project")
[[ -n $targets ]] || cannot_check "No target in $project"
if [[ $targets != com.apple.product-type.application ]]; then
  echo "$project has another target than the app:" >&2
  echo "$targets" >&2
  exit 1
fi
configurations=$(grep -cE '^[[:space:]]*PRODUCT_BUNDLE_IDENTIFIER = ' "$project") ||
  cannot_check "No configuration of the app in $project"
signed=$(sed -nE 's/^[[:space:]]*CODE_SIGN_ENTITLEMENTS = "?([^";]*)"?;$/\1/p' "$project")
if [[ -z $signed || $(grep -c '' <<<"$signed") -ne $configurations ]]; then
  echo "$project does not sign every configuration of the app with its entitlements." >&2
  exit 1
fi
while IFS= read -r file; do
  [[ -f $2/$file ]] || cannot_check "No entitlements at $2/$file"
  entitlements=$(plutil -convert json -o - "$2/$file") || cannot_check "Cannot read $2/$file"
  if [[ ${entitlements//[[:space:]]/} != "$expected_entitlements" ]]; then
    echo "$2/$file does not hold exactly the expected entitlements:" >&2
    echo "  expected: $expected_entitlements" >&2
    echo "  found:    $entitlements" >&2
    exit 1
  fi
done <<<"$signed"

echo "$1: no URL scheme, encryption declared, no development client, no test code, no extension, and the expected entitlements in $2."
