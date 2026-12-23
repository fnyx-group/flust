import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { TESTED_PODS } from '../plugins/with-ios-unit-tests';

const script = path.join(__dirname, 'ios-unit-tests.sh');

// Each fake logs its call, one per line, in $FAKE_LOG.
const fakePnpm = `#!/usr/bin/env bash
echo "pnpm $* FLUST_IOS_TESTS=$FLUST_IOS_TESTS" >> "$FAKE_LOG"
mkdir -p ios
exit "\${FAKE_PREBUILD:-0}"
`;

const fakePod = `#!/usr/bin/env bash
echo "pod $* in $(basename "$PWD")" >> "$FAKE_LOG"
`;

// simctl prints $FAKE_SIMULATORS; xcresulttool prints the summary.json that the fake xcodebuild
// left in the result bundle.
const fakeXcrun = `#!/usr/bin/env bash
echo "xcrun $*" >> "$FAKE_LOG"
case $1 in
  simctl) cat "$FAKE_SIMULATORS" ;;
  xcresulttool) cat "\${@: -1}/summary.json" ;;
  *) exit 1 ;;
esac
`;

// Passes three tests, or as $FAKE_FAILS, $FAKE_BROKEN and $FAKE_EMPTY say for one pod: a failed
// test, tests that do not build, or no test at all.
const fakeXcodebuild = `#!/usr/bin/env bash
echo "xcodebuild $*" >> "$FAKE_LOG"
for ((i = 1; i <= $#; i++)); do
  j=$((i + 1))
  [[ \${!i} == -scheme ]] && pod=\${!j%-Unit-Tests}
  [[ \${!i} == -resultBundlePath ]] && results=\${!j}
done
if [[ $pod == "$FAKE_BROKEN" ]]; then
  echo "Tests/Broken.swift:3:1: error: cannot find 'nothing' in scope"
  exit 65
fi
mkdir -p "$results"
if [[ $pod == "$FAKE_EMPTY" ]]; then
  echo '{"totalTestCount":0,"passedTests":0,"failedTests":0,"skippedTests":0,"testFailures":[]}' > "$results/summary.json"
  exit 0
fi
echo "Test Case '-[$pod.Tests testOne]' passed (0.001 seconds)."
echo "Test Case '-[$pod.Tests testTwo]' passed (0.001 seconds)."
if [[ $pod == "$FAKE_FAILS" ]]; then
  echo "Test Case '-[$pod.Tests testThree]' failed (0.001 seconds)."
  echo '{"totalTestCount":3,"passedTests":2,"failedTests":1,"skippedTests":0,"testFailures":[{"testName":"testThree()","testIdentifierString":"Tests/testThree()","failureText":"XCTAssertEqual failed"}]}' > "$results/summary.json"
  exit 65
fi
echo "Test Case '-[$pod.Tests testThree]' skipped (0.001 seconds)."
echo '{"totalTestCount":3,"passedTests":2,"failedTests":0,"skippedTests":1,"testFailures":[]}' > "$results/summary.json"
`;

const IPHONE_26 = 'AAAA-2650';
const SIMULATORS = {
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-18-6': [
      { name: 'iPhone 16', udid: 'AAAA-1860', isAvailable: true },
    ],
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      { name: 'iPad Air 13-inch (M3)', udid: 'BBBB-2650', isAvailable: true },
      { name: 'iPhone 17 Pro', udid: 'CCCC-2650', isAvailable: false },
      { name: 'iPhone 17', udid: IPHONE_26, isAvailable: true },
    ],
    'com.apple.CoreSimulator.SimRuntime.iOS-26-0': [
      { name: 'iPhone 17', udid: 'AAAA-2600', isAvailable: true },
    ],
    'com.apple.CoreSimulator.SimRuntime.watchOS-26-0': [
      { name: 'iPhone-like Watch', udid: 'DDDD-2600', isAvailable: true },
    ],
  },
};

let folder: string;

function write(file: string, content: string, mode = 0o644) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
  fs.chmodSync(path.join(folder, file), mode);
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ios-unit-tests-'));
  write('bin/pnpm', fakePnpm, 0o755);
  write('bin/pod', fakePod, 0o755);
  write('bin/xcrun', fakeXcrun, 0o755);
  write('bin/xcodebuild', fakeXcodebuild, 0o755);
  write('simulators.json', JSON.stringify(SIMULATORS));
  fs.mkdirSync(path.join(folder, 'scripts'));
  for (const file of ['ios-unit-tests.sh', 'ios-simulator.sh']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(folder, 'scripts', file));
  }
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

// What the script reads from its environment, left out of the one it inherits: a run in CI or a
// shell that sets them would change what the tests see.
const SCRIPT_ENV = ['GITHUB_STEP_SUMMARY', 'IOS_SIMULATOR', 'FLUST_IOS_TESTS'];

function run(env: Record<string, string> = {}) {
  const inherited = { ...process.env };
  for (const name of SCRIPT_ENV) delete inherited[name];
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'ios-unit-tests.sh')], {
    encoding: 'utf8',
    env: {
      ...inherited,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      FAKE_LOG: path.join(folder, 'calls.log'),
      FAKE_SIMULATORS: path.join(folder, 'simulators.json'),
      ...env,
    },
  });
  const log = path.join(folder, 'calls.log');
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  return { status: result.status, output: result.stdout, errors: result.stderr, calls };
}

const tests = (calls: string[]) => calls.filter((call) => call.startsWith('xcodebuild '));

describe('ios-unit-tests.sh', () => {
  it('runs the tests of each pod listed by the plugin', () => {
    const listed = /^pods=\(\n([\s\S]*?)\n\)$/m.exec(fs.readFileSync(script, 'utf8'))?.[1];
    expect(listed?.split('\n').map((line) => line.trim())).toEqual(
      TESTED_PODS.map(({ pod }) => pod),
    );
  });

  it('prebuilds with the test specs, then tests each pod on the newest iPhone', () => {
    const { status, output, errors, calls } = run();

    expect(status).toBe(0);
    expect(calls[0]).toBe(
      'pnpm expo prebuild --platform ios --clean --no-install FLUST_IOS_TESTS=1',
    );
    expect(calls[1]).toBe('pod install in ios');
    expect(errors).toContain('Simulator: iPhone 17, iOS 26.5');
    const builds = tests(calls);
    expect(builds).toHaveLength(TESTED_PODS.length);
    TESTED_PODS.forEach(({ pod }, index) => {
      expect(builds[index]).toMatch(
        new RegExp(`^xcodebuild test -workspace ios/flust.xcworkspace -scheme ${pod}-Unit-Tests `),
      );
      expect(builds[index]).toContain(`-destination id=${IPHONE_26} `);
      expect(output).toContain(`Test Case '-[${pod}.Tests testOne]' passed`);
      expect(output).toContain(`${pod}: 3 tests, 2 passed, 0 failed, 1 skipped`);
    });
  });

  it('writes the summary on the page of a GitHub Actions run', () => {
    const summary = path.join(folder, 'step-summary.md');
    fs.writeFileSync(summary, 'Before\n');

    expect(run({ GITHUB_STEP_SUMMARY: summary }).status).toBe(0);

    const lines = TESTED_PODS.map(({ pod }) => `${pod}: 3 tests, 2 passed, 0 failed, 1 skipped`);
    expect(fs.readFileSync(summary, 'utf8')).toBe(
      ['Before', '```', `iOS unit tests on the simulator ${IPHONE_26}:`, ...lines, '```', ''].join(
        '\n',
      ),
    );
  });

  it('uses the simulator it is given', () => {
    const { status, calls } = run({ IOS_SIMULATOR: 'EEEE' });

    expect(status).toBe(0);
    expect(calls.some((call) => call.startsWith('xcrun simctl'))).toBe(false);
    for (const build of tests(calls)) expect(build).toContain('-destination id=EEEE ');
  });

  it('fails on a failed test, with its message, and still runs the other pods', () => {
    const { status, output, errors, calls } = run({ FAKE_FAILS: 'FlustBackup' });

    expect(status).toBe(1);
    expect(output).toContain("Test Case '-[FlustBackup.Tests testThree]' failed");
    expect(output).toContain('FlustBackup: 3 tests, 2 passed, 1 failed, 0 skipped');
    expect(output).toContain('  FAILED Tests/testThree(): XCTAssertEqual failed');
    expect(errors).toContain('Failed: FlustBackup');
    expect(tests(calls)).toHaveLength(TESTED_PODS.length);
  });

  it('fails on tests that do not build, with the error', () => {
    const { status, output, errors } = run({ FAKE_BROKEN: 'FlustVideo' });

    expect(status).toBe(1);
    expect(output).toContain("error: cannot find 'nothing' in scope");
    expect(output).toContain('FlustVideo: no test ran');
    expect(errors).toContain('Failed: FlustVideo');
  });

  it('fails when a pod has no test', () => {
    const { status, output } = run({ FAKE_EMPTY: 'FlustPrivacy' });

    expect(status).toBe(1);
    expect(output).toContain('FlustPrivacy: no test ran');
  });

  it('cannot run without an iPhone simulator', () => {
    write('simulators.json', JSON.stringify({ devices: {} }));

    const { status, errors, calls } = run();

    expect(status).toBe(2);
    expect(errors).toContain('No available iPhone simulator');
    expect(tests(calls)).toEqual([]);
  });

  it('cannot run when ios/ cannot be generated', () => {
    const { status, errors, calls } = run({ FAKE_PREBUILD: '1' });

    expect(status).toBe(2);
    expect(errors).toContain('Cannot generate ios/ with the test specs.');
    expect(calls.some((call) => call.startsWith('pod '))).toBe(false);
  });
});
