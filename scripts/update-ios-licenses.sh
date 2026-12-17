#!/usr/bin/env bash
# Regenerates src/features/settings/third-party-licenses.ios.json from the iOS production build:
# the pods that pod install linked, from ios/Podfile.lock, and the packages in the source map of
# the Release JavaScript bundle (docs/decisions/0043-third-party-licenses.md). With --check, fails
# when the committed file differs instead of writing it, and --output writes what the build ships
# to another file, also with --check. Build the app first on macOS, as the ios-build job of CI
# does, with the source map where this script reads it:
#
#   APP_VARIANT=production pnpm expo prebuild --platform ios --clean --no-install
#   (cd ios && pod install)
#   (cd ios && xcodebuild build -workspace flust.xcworkspace -scheme flust -configuration Release \
#     -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' ARCHS=arm64 \
#     CODE_SIGNING_ALLOWED=NO SOURCEMAP_FILE="$PWD/build/main.jsbundle.map")
#
# Exits with 1 when a dependency has no license text or a license not allowed, or when the file
# is out of date, and with 2 when the build is missing or is not the production one.
# Usage: scripts/update-ios-licenses.sh [--check] [--output <file>]
set -euo pipefail

repository=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
ios="$repository/ios"
options=()
while [[ $# -gt 0 ]]; do
  case $1 in
    --check)
      options+=(--check)
      shift
      ;;
    --output)
      if [[ $# -lt 2 ]]; then
        echo "--output needs a path." >&2
        exit 2
      fi
      options+=(--output "$2")
      shift 2
      ;;
    *)
      echo "Usage: $0 [--check] [--output <file>]" >&2
      exit 2
      ;;
  esac
done
lock="$ios/Podfile.lock"
sourcemap="$ios/build/main.jsbundle.map"

if [[ ! -f $lock || ! -f $sourcemap ]]; then
  echo "No Podfile.lock at $lock or no source map at $sourcemap: build the production Release first." >&2
  exit 2
fi
if ! grep -q '^PODS:$' "$lock"; then
  echo "$lock is not a Podfile.lock: it has no PODS section." >&2
  exit 2
fi

# The development variant links other pods, such as the development client: its notices would be
# wrong for the store build. The production app has no other bundle identifier.
if ! grep -Eq 'PRODUCT_BUNDLE_IDENTIFIER = "?org\.fnyxgroup\.flust"?;' "$ios/flust.xcodeproj/project.pbxproj" 2>/dev/null; then
  echo "ios/ is not the production prebuild: run it with APP_VARIANT=production." >&2
  exit 2
fi

node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "$repository/scripts/build-licenses.ts" \
  --platform ios --sourcemap "$sourcemap" --podfile-lock "$lock" ${options[@]+"${options[@]}"}
