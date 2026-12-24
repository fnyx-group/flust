#!/usr/bin/env bash
# Runs the Maestro flows of e2e/maestro that iOS has, listed by e2e/maestro/config-ios.yaml, against
# a production Release build of the app on a new iPhone simulator
# (docs/decisions/0031-end-to-end-tests.md). The app is checked first with
# scripts/check-ios-release.sh, so the flows run on what would ship. It must be signed to run
# locally, without an account, as docs/development/release.md#local-ios-build builds it: an unsigned
# app has no keychain, and flust cannot keep its key.
# The simulator is created for the run, in English, and deleted at the end: no other one is touched.
# Maestro's analytics, update check and test analysis notice are turned off, as in
# scripts/e2e-android.sh.
# Needs a Mac with Xcode, Node, Java and Maestro. The ios-e2e job of the native builds runs it.
#
# Usage: scripts/e2e-ios.sh [--app <flust.app>] [--ios <prebuilt ios folder>] [--output <folder>]
#   [flow.yaml ...]
# When a flow fails or the run is interrupted, what Maestro kept of each flow, the simulator's log
# and screenshots among them, stays in the output folder, a temporary one by default, and its path is
# printed. When every flow passes, the run deletes what it wrote there. A folder that already holds
# something is refused, so that nothing else can go with it.
# Exits with 1 when a flow or the check of the app fails, 2 when the flows cannot run.
set -euo pipefail

# Read by Maestro 2.12.1: any value turns analytics off, "true" turns the others off.
export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_DISABLE_UPDATE_CHECK=true
export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
# How long Maestro waits for its driver, in milliseconds: the first start is slow on a CI runner.
export MAESTRO_DRIVER_STARTUP_TIMEOUT=300000

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
# shellcheck source=scripts/ios-simulator.sh
source "$root/scripts/ios-simulator.sh"
ios=$root/ios
app=$root/ios/build/Build/Products/Release-iphonesimulator/flust.app
output=
flows=()

fail() {
  echo "$1" >&2
  exit 2
}

while [[ $# -gt 0 ]]; do
  case $1 in
    --app | --ios | --output)
      [[ $# -ge 2 && -n $2 ]] || fail "$1 needs a path."
      case $1 in
        --app) app=$2 ;;
        --ios) ios=$2 ;;
        --output) output=$2 ;;
      esac
      shift 2
      ;;
    -*)
      fail "Unknown option: $1"
      ;;
    *)
      [[ -f $1 ]] || fail "No flow at $1."
      flows+=("$1")
      shift
      ;;
  esac
done
if [[ -n $output && -e $output ]]; then
  [[ -d $output ]] || fail "$output is not a folder."
  held=$(ls -A "$output") || fail "Cannot read $output."
  [[ -z $held ]] || fail "$output is not empty: give --output a new or empty folder."
fi
if [[ ${#flows[@]} -eq 0 ]]; then
  flows=(--config "$root/e2e/maestro/config-ios.yaml" "$root/e2e/maestro")
fi

for tool in xcrun node; do
  command -v "$tool" >/dev/null || fail "$tool not found: run this on a Mac with Xcode and Node."
done
command -v maestro >/dev/null || fail "maestro not found: see docs/development/setup.md#end-to-end-tests."
[[ -d $app ]] || fail "No app at $app: build it as described in docs/development/release.md#local-ios-build."

"$root/scripts/check-ios-release.sh" "$app" "$ios"
# Xcode writes the entitlements of a simulator app there when it signs it.
[[ -n $(xcrun otool -X -s __TEXT __entitlements "$app/flust") ]] ||
  fail "$app is not signed, so it has no keychain: build it as described in docs/development/release.md#local-ios-build."

read -r _ device_type runtime < <(newest_iphone) ||
  fail "No available iPhone simulator: add one in Xcode."

simulator=
face_pid=
status=1
created=
if [[ -z $output ]]; then
  output=$(mktemp -d "${TMPDIR:-/tmp}/flust-e2e-ios.XXXXXX") || fail "Cannot create a temporary folder."
  created=1
elif [[ ! -d $output ]]; then
  mkdir -p "$output" || fail "Cannot create $output."
  created=1
fi

# shellcheck disable=SC2317,SC2329 # Called by trap restore EXIT, which shellcheck does not follow.
restore() {
  [[ -z $face_pid ]] || kill "$face_pid" 2>/dev/null || true
  if [[ -n $simulator ]]; then
    xcrun simctl shutdown "$simulator" 2>/dev/null || true
    xcrun simctl delete "$simulator" || echo "Could not delete the simulator $simulator." >&2
  fi
  if [[ $status -eq 0 ]]; then
    rm -rf "$output/maestro" "$output/debug"
    # Kept if something else was put there meanwhile.
    [[ -z $created ]] || rmdir "$output" 2>/dev/null || true
  else
    echo "Logs and screenshots of this run: $output" >&2
  fi
}
trap restore EXIT

simulator=$(xcrun simctl create "flust e2e" "$device_type" "$runtime") || fail "Cannot create a simulator."
xcrun simctl bootstatus "$simulator" -b >/dev/null || fail "The simulator $simulator does not start."

# The flows tap the system's dialogs in English and read American times. The keyboard must type what
# it is given, with no correction and without the page that introduces it. The second start applies
# them to every process.
preference() {
  xcrun simctl spawn "$simulator" defaults write "$@" || fail "Cannot set up the simulator."
}
preference -g AppleLanguages -array en-US
preference -g AppleLocale -string en_US
preference com.apple.Preferences KeyboardAutocorrection -bool false
preference com.apple.Preferences KeyboardPrediction -bool false
preference com.apple.keyboard.preferences DidShowContinuousPathIntroduction -bool true
# Two services of iOS that flust does not use, and that a CI machine with 7 GB of memory cannot
# carry. The one for push connects again several times a second without end. The one for widgets
# starts those of every Apple app, and is killed and started again for minutes. Like the preferences,
# this applies from the second start.
unused=(com.apple.apsd com.apple.chronod)
for service in "${unused[@]}"; do
  xcrun simctl spawn "$simulator" launchctl disable "system/$service" ||
    fail "Cannot set up the simulator."
done
xcrun simctl shutdown "$simulator" || fail "The simulator $simulator does not stop."
xcrun simctl bootstatus "$simulator" -b >/dev/null || fail "The simulator $simulator does not start."

services=$(xcrun simctl spawn "$simulator" launchctl list) || fail "Cannot read the simulator's services."
for service in "${unused[@]}"; do
  [[ $services != *"$service"* ]] || fail "$service still runs in the simulator."
done

xcrun simctl install "$simulator" "$app" || fail "The simulator refuses $app."

# Face ID is enrolled, and scripts/simulator-face.ts shows a face when a flow asks for it.
enrolled=com.apple.BiometricKit.enrollmentChanged
xcrun simctl spawn "$simulator" notifyutil -s "$enrolled" 1 -p "$enrolled" ||
  fail "Cannot enroll Face ID on the simulator."
mkfifo "$output/face"
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "$root/scripts/simulator-face.ts" "$simulator" >"$output/face" &
face_pid=$!
read -r face <"$output/face" || face=
rm "$output/face"
[[ -n $face ]] || fail "scripts/simulator-face.ts did not start."

# A new simulator keeps the machine busy for minutes. On one short of memory, everything then waits
# for the disk: an app takes a minute to start, and Maestro's driver dies, which fails every flow
# after it. The flows start once fewer than 15 threads wait for each core.
settle() {
  local cores load tries
  cores=$(sysctl -n hw.ncpu) || fail "Cannot read how many cores the machine has."
  for ((tries = 0; tries < 90; tries++)); do
    read -r _ load _ < <(LC_ALL=C sysctl -n vm.loadavg) || true
    [[ $load =~ ^[0-9]+(\.[0-9]+)?$ ]] || fail "Cannot read the load of the machine."
    if ((${load%.*} < cores * 15)); then
      echo "The machine is ready after $((tries * 10)) seconds, with a load of $load."
      return
    fi
    sleep 10
  done
  fail "The machine is still too busy after 15 minutes, with a load of $load."
}
settle

# status stays 1 until Maestro returns, so an interrupted run keeps its logs.
if maestro --device "$simulator" test --env FACE="$face" --test-output-dir "$output/maestro" \
  --debug-output "$output/debug" --flatten-debug-output "${flows[@]}"; then
  status=0
fi
exit "$status"
