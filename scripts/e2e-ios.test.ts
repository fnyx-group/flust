import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Each fake logs its call, one per line, in $FAKE_LOG.
const fakeXcrun = `#!/usr/bin/env bash
echo "xcrun $*" >> "$FAKE_LOG"
case "$1 $2" in
  "simctl $FAKE_BROKEN") exit 1 ;;
  "otool -X") echo "$FAKE_ENTITLEMENTS" ;;
  "simctl list") cat "$FAKE_SIMULATORS" ;;
  "simctl create") echo NEW-UDID ;;
  "simctl spawn") [[ $* != *"launchctl list"* ]] || echo "- 0 $FAKE_SERVICE" ;;
esac
`;

// Gives the loads of $FAKE_LOADS one after the other, then the last one again.
const fakeSysctl = `#!/usr/bin/env bash
if [[ $2 == hw.ncpu ]]; then echo 3; exit; fi
asked=$(grep -c '^load$' "$FAKE_LOG")
echo load >> "$FAKE_LOG"
read -ra loads <<< "$FAKE_LOADS"
[[ \${#loads[@]} -gt 0 ]] || exit 1
[[ $asked -lt \${#loads[@]} ]] || asked=$((\${#loads[@]} - 1))
echo "{ \${loads[$asked]} 99.00 99.00 }"
`;

const fakeMaestro = `#!/usr/bin/env bash
echo "maestro $* analytics=$MAESTRO_CLI_NO_ANALYTICS update=$MAESTRO_DISABLE_UPDATE_CHECK notice=$MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED" >> "$FAKE_LOG"
for argument in "$@"; do
  [[ $argument != FACE=* ]] || curl -sS -o /dev/null -w 'face %{http_code}\\n' -d "$FAKE_FACE" "\${argument#FACE=}" >> "$FAKE_LOG"
done
while [[ -n \${FAKE_WRITES:-} && $# -gt 0 ]]; do
  if [[ $1 == --test-output-dir || $1 == --debug-output ]]; then mkdir -p "$2" && touch "$2/log"; fi
  [[ $1 != --debug-output || -z \${FAKE_OTHER:-} ]] || touch "$(dirname "$2")/other"
  shift
done
exit "\${FAKE_MAESTRO:-0}"
`;

const fakeCheck = `#!/usr/bin/env bash
echo "check $*" >> "$FAKE_LOG"
exit "\${FAKE_CHECK:-0}"
`;

const SIMULATORS = {
  devices: {
    'com.apple.CoreSimulator.SimRuntime.iOS-26-0': [
      { name: 'iPhone 17', udid: 'OLD', isAvailable: true, deviceTypeIdentifier: 'type.iPhone-17' },
    ],
    'com.apple.CoreSimulator.SimRuntime.iOS-26-5': [
      { name: 'iPad Air', udid: 'PAD', isAvailable: true, deviceTypeIdentifier: 'type.iPad-Air' },
      {
        name: 'iPhone 17 Pro',
        udid: 'MINE',
        isAvailable: true,
        deviceTypeIdentifier: 'type.iPhone-17-Pro',
      },
    ],
  },
};

let folder: string;
let output: string;

function write(file: string, content: string, mode = 0o644) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
  fs.chmodSync(path.join(folder, file), mode);
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-ios-'));
  output = path.join(folder, 'output');
  write('bin/xcrun', fakeXcrun, 0o755);
  write('bin/maestro', fakeMaestro, 0o755);
  write('bin/sysctl', fakeSysctl, 0o755);
  write('bin/sleep', '#!/usr/bin/env bash\n', 0o755);
  write('scripts/check-ios-release.sh', fakeCheck, 0o755);
  write('simulators.json', JSON.stringify(SIMULATORS));
  write('flust.app/flust', '');
  write('journal.yaml', '');
  for (const file of ['e2e-ios.sh', 'ios-simulator.sh', 'simulator-face.ts']) {
    fs.copyFileSync(path.join(__dirname, file), path.join(folder, 'scripts', file));
  }
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function run(env: Record<string, string> = {}, args: string[] = []) {
  const result = spawnSync(
    'bash',
    [
      path.join(folder, 'scripts', 'e2e-ios.sh'),
      '--app',
      path.join(folder, 'flust.app'),
      '--output',
      output,
      ...args,
    ],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
        FAKE_LOG: path.join(folder, 'calls.log'),
        FAKE_SIMULATORS: path.join(folder, 'simulators.json'),
        FAKE_ENTITLEMENTS: '0000000100000000 6d783f3c',
        FAKE_BROKEN: 'nothing',
        FAKE_FACE: 'match',
        FAKE_LOADS: '4.50',
        FAKE_SERVICE: 'com.apple.securityd',
        ...env,
      },
    },
  );
  const log = path.join(folder, 'calls.log');
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  return { status: result.status, errors: result.stderr, calls };
}

const flows = (calls: string[]) => calls.filter((call) => call.startsWith('maestro '));
const deleted = (calls: string[]) => calls.filter((call) => call.startsWith('xcrun simctl delete'));

describe('e2e-ios.sh', () => {
  it('checks the app, then runs the flows of iOS on a new iPhone that it deletes', () => {
    const { status, calls } = run();

    expect(status).toBe(0);
    const app = path.join(folder, 'flust.app');
    expect(calls[0]).toBe(`check ${app} ${path.join(folder, 'ios')}`);
    expect(calls).toContain(
      'xcrun simctl create flust e2e type.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-26-5',
    );
    expect(calls).toContain(`xcrun simctl install NEW-UDID ${app}`);
    expect(flows(calls)).toHaveLength(1);
    expect(flows(calls)[0]).toContain('maestro --device NEW-UDID test ');
    expect(flows(calls)[0]).toContain(
      `--config ${folder}/e2e/maestro/config-ios.yaml ${folder}/e2e/maestro `,
    );
    expect(flows(calls)[0]).toContain('analytics=1 update=true notice=true');
    expect(calls.at(-1)).toBe('xcrun simctl delete NEW-UDID');
    expect(deleted(calls)).toHaveLength(1);
  });

  it.each(['com.apple.apsd', 'com.apple.chronod'])(
    'turns %s off before the simulator starts again, and does not run if it is still there',
    (service) => {
      const { calls } = run();
      const off = calls.indexOf(`xcrun simctl spawn NEW-UDID launchctl disable system/${service}`);
      expect(off).toBeGreaterThan(-1);
      expect(off).toBeLessThan(calls.indexOf('xcrun simctl shutdown NEW-UDID'));

      const failed = run({ FAKE_SERVICE: service });
      expect(failed.status).toBe(2);
      expect(failed.errors).toContain(`${service} still runs in the simulator.`);
    },
  );

  it('starts the flows only once the machine has settled', () => {
    const { status, calls } = run({ FAKE_LOADS: '310.20 45.00 44.90' });

    expect(status).toBe(0);
    expect(calls.filter((call) => call === 'load')).toHaveLength(3);
    expect(calls.lastIndexOf('load')).toBeLessThan(calls.indexOf(flows(calls)[0] ?? ''));
  });

  it('cannot run on a machine that stays too busy', () => {
    const { status, errors, calls } = run({ FAKE_LOADS: '310.20' });

    expect(status).toBe(2);
    expect(errors).toContain('still too busy after 15 minutes, with a load of 310.20');
    expect(flows(calls)).toEqual([]);
    expect(deleted(calls)).toHaveLength(1);
  });

  it('refuses an output folder that holds something, before anything else, and leaves it as it is', () => {
    write('output/holiday.jpg', 'mine');

    const { status, errors, calls } = run();

    expect(status).toBe(2);
    expect(errors).toContain(`${output} is not empty`);
    expect(calls).toEqual([]);
    expect(fs.readFileSync(path.join(output, 'holiday.jpg'), 'utf8')).toBe('mine');
  });

  it('refuses an output that is a file', () => {
    write('output', 'mine');

    expect(run().status).toBe(2);
    expect(fs.readFileSync(output, 'utf8')).toBe('mine');
  });

  it('deletes only what it wrote', () => {
    fs.mkdirSync(output);
    expect(run({ FAKE_WRITES: '1' }).status).toBe(0);
    expect(fs.readdirSync(output)).toEqual([]);

    fs.rmdirSync(output);
    expect(run({ FAKE_WRITES: '1', FAKE_OTHER: '1' }).status).toBe(0);
    expect(fs.readdirSync(output)).toEqual(['other']);
  });

  it.each(['', 'busy'])('cannot run when the load reads as "%s"', (load) => {
    const { status, errors, calls } = run({ FAKE_LOADS: load });

    expect(status).toBe(2);
    expect(errors).toContain('Cannot read the load of the machine.');
    expect(flows(calls)).toEqual([]);
  });

  it('keeps nothing of a run that passes', () => {
    expect(run().status).toBe(0);
    expect(fs.existsSync(output)).toBe(false);
  });

  it('runs only the flows it is given', () => {
    const flow = path.join(folder, 'journal.yaml');

    const { status, calls } = run({}, [flow]);

    expect(status).toBe(0);
    expect(flows(calls)[0]).toContain(` ${flow} `);
    expect(flows(calls)[0]).not.toContain('--config');
  });

  it('fails when a flow fails, keeps the logs and still deletes the simulator', () => {
    const { status, errors, calls } = run({ FAKE_MAESTRO: '3' });

    expect(status).toBe(1);
    expect(errors).toContain(`Logs and screenshots of this run: ${output}`);
    expect(fs.existsSync(output)).toBe(true);
    expect(deleted(calls)).toEqual(['xcrun simctl delete NEW-UDID']);
  });

  it.each([1, 2])('stops with the code of the release check: %s', (code) => {
    const { status, calls } = run({ FAKE_CHECK: String(code) });

    expect(status).toBe(code);
    expect(calls).toHaveLength(1);
  });

  it('cannot run an app without a signature', () => {
    const { status, errors, calls } = run({ FAKE_ENTITLEMENTS: '' });

    expect(status).toBe(2);
    expect(errors).toContain('is not signed');
    expect(flows(calls)).toEqual([]);
  });

  it('cannot run without an iPhone simulator', () => {
    write('simulators.json', JSON.stringify({ devices: {} }));

    const { status, errors, calls } = run();

    expect(status).toBe(2);
    expect(errors).toContain('No available iPhone simulator');
    expect(calls.some((call) => call.startsWith('xcrun simctl create'))).toBe(false);
  });

  it.each(['match', 'nomatch'])('shows a face to the simulator when a flow asks: %s', (face) => {
    const { status, calls } = run({ FAKE_FACE: face });

    expect(status).toBe(0);
    expect(calls).toContain(
      `xcrun simctl spawn NEW-UDID notifyutil -p com.apple.BiometricKit_Sim.pearl.${face}`,
    );
    expect(calls).toContain('face 204');
  });

  it('shows nothing for another request', () => {
    const { calls } = run({ FAKE_FACE: 'other' });

    expect(calls).toContain('face 400');
    expect(calls.some((call) => call.includes('BiometricKit_Sim'))).toBe(false);
  });

  it.each(['create', 'bootstatus', 'spawn', 'shutdown', 'install'])(
    'cannot run when simctl %s fails',
    (command) => {
      const { status, calls } = run({ FAKE_BROKEN: command });

      expect(status).toBe(2);
      expect(flows(calls)).toEqual([]);
    },
  );

  it.each([[['--app']], [['--unknown']], [['missing.yaml']]])(
    'refuses the arguments %s',
    (args) => {
      const { status, calls } = run({}, args);

      expect(status).toBe(2);
      expect(calls).toEqual([]);
    },
  );
});
