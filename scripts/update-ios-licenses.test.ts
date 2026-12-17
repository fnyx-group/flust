import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'update-ios-licenses.sh');

// Stands for Node running scripts/build-licenses.ts: prints what it was given.
const fakeNode = `#!/usr/bin/env bash
printf '%s\\n' "$@"
exit "\${FAKE_STATUS:-0}"
`;

const LOCK = 'PODS:\n  - ExpoModulesCore (58.0.10)\n\nCOCOAPODS: 1.16.2\n';
const PROJECT = (identifier: string) =>
  `buildSettings = {\n\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = "${identifier}";\n\t\t\t};\n`;

let folder: string;

function write(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
}

// A production prebuild after pod install and the Release build.
function build({ lock = LOCK, identifier = 'org.fnyxgroup.flust' } = {}) {
  write('ios/Podfile.lock', lock);
  write('ios/build/main.jsbundle.map', '{"sources":[]}');
  write('ios/flust.xcodeproj/project.pbxproj', PROJECT(identifier));
}

function run(args: string[] = [], env: Record<string, string> = {}) {
  const result = spawnSync(
    'bash',
    [path.join(folder, 'scripts', 'update-ios-licenses.sh'), ...args],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${path.join(folder, 'bin')}:${process.env.PATH ?? ''}`,
        ...env,
      },
    },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

beforeEach(() => {
  folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ios-licenses-')));
  write('bin/node', fakeNode);
  fs.chmodSync(path.join(folder, 'bin', 'node'), 0o755);
  write('scripts/update-ios-licenses.sh', fs.readFileSync(script, 'utf8'));
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

describe('update-ios-licenses.sh', () => {
  it('builds the iOS notices from the Podfile.lock and the source map of the build', () => {
    build();
    const { status, stdout } = run(['--check', '--output', '/tmp/out.json']);

    expect(status).toBe(0);
    expect(stdout.split('\n')).toEqual([
      '--disable-warning=MODULE_TYPELESS_PACKAGE_JSON',
      path.join(folder, 'scripts', 'build-licenses.ts'),
      '--platform',
      'ios',
      '--sourcemap',
      path.join(folder, 'ios', 'build', 'main.jsbundle.map'),
      '--podfile-lock',
      path.join(folder, 'ios', 'Podfile.lock'),
      '--check',
      '--output',
      '/tmp/out.json',
      '',
    ]);
  });

  it('writes the committed file without options', () => {
    build();
    const { status, stdout } = run();

    expect(status).toBe(0);
    expect(stdout).not.toContain('--check');
    expect(stdout).not.toContain('--output');
  });

  it('fails with the notices when they are out of date or not allowed', () => {
    build();

    expect(run(['--check'], { FAKE_STATUS: '1' }).status).toBe(1);
  });

  it('cannot read a build that is not there', () => {
    const { status, stderr } = run(['--check']);

    expect(status).toBe(2);
    expect(stderr).toContain('build the production Release first');
  });

  it('cannot read what is not a Podfile.lock', () => {
    build({ lock: 'COCOAPODS: 1.16.2\n' });

    expect(run().status).toBe(2);
  });

  // The development variant links the development client, which production leaves out.
  it('refuses the development prebuild', () => {
    build({ identifier: 'org.fnyxgroup.flust.dev' });
    const { status, stderr } = run(['--check']);

    expect(status).toBe(2);
    expect(stderr).toContain('not the production prebuild');
  });

  it.each([[['--output']], [['--apk', 'app.apk']]])('refuses %j', (args) => {
    build();

    expect(run(args).status).toBe(2);
  });
});
