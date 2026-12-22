#!/usr/bin/env bash
# Runs the XCTest unit tests of flust's pods on an iOS simulator: the backup format, its cipher,
# Argon2id and the file helpers of modules/flust-backup, the rules of the Screen Time filter of
# modules/flust-filter, the erase marker of modules/flust-video and the clock of
# modules/flust-privacy (docs/decisions/0063-ios-unit-tests.md). Regenerates ios/ with
# the test specs that plugins/with-ios-unit-tests.ts adds when FLUST_IOS_TESTS is 1, installs the
# pods, runs the tests of each pod with xcodebuild, then prints each test and a summary. Needs a Mac
# with Xcode, CocoaPods, Node and the JavaScript dependencies. The ios-test job of the native builds
# runs it.
#
# Usage: scripts/ios-unit-tests.sh
# ios/ is replaced, as by pnpm expo prebuild --clean: prebuild again with --clean before building
# the app.
# IOS_SIMULATOR gives the UDID of the simulator, the newest available iPhone by default. The logs and
# the result bundles stay in ios/build/unit-tests. Exits with 1 when a test fails or does not build,
# 2 when the tests cannot run.
set -euo pipefail

root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

# The pods of TESTED_PODS in plugins/with-ios-unit-tests.ts, which a Jest test keeps the same.
pods=(
  FlustBackup
  FlustFilter
  FlustPrivacy
  FlustVideo
)

fail() {
  echo "$1" >&2
  exit 2
}

[[ $# -eq 0 ]] || fail "Usage: $0"
for tool in xcodebuild xcrun pod pnpm node; do
  command -v "$tool" >/dev/null || fail "$tool not found: run this on a Mac with Xcode, CocoaPods and Node."
done

cd "$root"
FLUST_IOS_TESTS=1 pnpm expo prebuild --platform ios --clean --no-install ||
  fail "Cannot generate ios/ with the test specs."
(cd ios && pod install) || fail "Cannot install the pods with their test specs."

# The newest iOS runtime first, and its first iPhone.
pick_simulator() {
  xcrun simctl list devices available --json | node -e '
    const { devices } = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const version = (runtime) => (runtime.match(/iOS-([\d-]+)$/)?.[1] ?? "").split("-").map(Number);
    const newer = (a, b) => {
      const [x, y] = [version(a), version(b)];
      for (let i = 0; i < Math.max(x.length, y.length); i++) {
        if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0);
      }
      return 0;
    };
    for (const runtime of Object.keys(devices).filter((key) => /\.iOS-/.test(key)).sort(newer)) {
      const phone = devices[runtime].find((device) => device.isAvailable && device.name.startsWith("iPhone"));
      if (phone) {
        console.log(phone.udid);
        console.error("Simulator: " + phone.name + ", " + runtime.replace(/^.*\.iOS-/, "iOS ").replace(/-/g, "."));
        process.exit(0);
      }
    }
    process.exit(1);
  '
}

simulator=${IOS_SIMULATOR:-}
if [[ -z $simulator ]]; then
  simulator=$(pick_simulator) || fail "No available iPhone simulator: add one in Xcode, or set IOS_SIMULATOR."
fi

out=$root/ios/build/unit-tests
mkdir -p "$out"

# What xcresulttool says of a run: the counts, then each failure with its message.
summarize() {
  xcrun xcresulttool get test-results summary --path "$2" | node -e '
    const pod = process.argv[1];
    const summary = JSON.parse(require("fs").readFileSync(0, "utf8"));
    console.log(pod + ": " + summary.totalTestCount + " tests, " + summary.passedTests + " passed, " +
      summary.failedTests + " failed, " + summary.skippedTests + " skipped");
    for (const failure of summary.testFailures ?? []) {
      const name = failure.testIdentifierString ?? failure.testName;
      console.log("  FAILED " + name + ": " + failure.failureText);
    }
    process.exit(summary.totalTestCount > 0 ? 0 : 1);
  ' "$1"
}

failed=()
summaries=()
for pod in "${pods[@]}"; do
  log=$out/$pod.log
  results=$out/$pod.xcresult
  rm -rf "$results"
  echo "== $pod"
  status=0
  xcodebuild test \
    -workspace ios/flust.xcworkspace \
    -scheme "$pod-Unit-Tests" \
    -destination "id=$simulator" \
    -derivedDataPath "$out/derived-data" \
    -resultBundlePath "$results" \
    -parallel-testing-enabled NO \
    CODE_SIGNING_ALLOWED=NO >"$log" 2>&1 || status=$?
  # Each test with its result, and the errors of the build or of a test.
  grep -E "^Test [Cc]ase .*(passed|failed|skipped)|: error:" "$log" || true
  if [[ -d $results ]] && summary=$(summarize "$pod" "$results"); then
    summaries+=("$summary")
  else
    summaries+=("$pod: no test ran, see $log")
    ((status != 0)) || status=1
  fi
  if ((status != 0)); then
    failed+=("$pod")
    echo "-- The end of $log:"
    tail -n 40 "$log"
  fi
done

echo
echo "iOS unit tests on the simulator $simulator:"
printf '%s\n' "${summaries[@]}"
# The same lines on the page of a GitHub Actions run.
if [[ -n ${GITHUB_STEP_SUMMARY:-} ]]; then
  {
    echo '```'
    echo "iOS unit tests on the simulator $simulator:"
    printf '%s\n' "${summaries[@]}"
    echo '```'
  } >>"$GITHUB_STEP_SUMMARY"
fi
if ((${#failed[@]} > 0)); then
  echo "Failed: ${failed[*]}" >&2
  exit 1
fi
