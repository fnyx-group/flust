#!/usr/bin/env bash
# Fails when the pods of a production iOS build hold a module of the development build: the
# development client and the modules only it depends on, and the web view of DOM components
# (docs/decisions/0044-production-modules.md). Reads the Podfile.lock that pod install wrote, which
# lists every pod linked into the app. Exits with 1 when one is there, 2 when it cannot be checked.
# Usage: scripts/check-ios-pods.sh <Podfile.lock>
set -euo pipefail

# The pod names of DEVELOPMENT_MODULES in plugins/with-production-modules.ts, as their podspecs
# name them. scripts/check-ios-pods.test.ts keeps both lists the same.
development_pods=(
  expo-dev-client
  expo-dev-launcher
  expo-dev-menu
  expo-dev-menu-interface
  EXManifests
  EXJSONUtils
  EXUpdatesInterface
  ExpoDomWebView
)

[[ $# -eq 1 && -f $1 ]] || {
  echo "Usage: $0 <Podfile.lock>" >&2
  exit 2
}
grep -q '^PODS:$' "$1" || {
  echo "$1 is not a Podfile.lock: it has no PODS section." >&2
  exit 2
}

found=()
for pod in "${development_pods[@]}"; do
  # A pod, one of its subspecs or a dependency on it, quoted or not, in any section.
  if grep -Eq "^ +- \"?${pod}(/| |\"|:|$)" "$1"; then
    found+=("$pod")
  fi
done

if ((${#found[@]} > 0)); then
  echo "$1 links modules of the development build into production:" >&2
  printf '  %s\n' "${found[@]}" >&2
  exit 1
fi

echo "$1: no module of the development build."
