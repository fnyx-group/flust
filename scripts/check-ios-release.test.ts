import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import appJson from '../app.json';

const script = path.join(__dirname, 'check-ios-release.sh');

// The property lists of these apps are written as JSON, which the fake plutil reads: -lint, -convert
// json, and -extract with the json or raw format, failing on a key that is not there, as plutil does.
const fakePlutil = `#!/usr/bin/env bash
[[ $1 == -lint ]] && exec "${process.execPath}" -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$2"
if [[ $1 == -convert ]]; then
  exec "${process.execPath}" -e '
    console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))))' "\${@: -1}"
fi
exec "${process.execPath}" -e '
  const [key, format, file] = process.argv.slice(1);
  const plist = JSON.parse(require("fs").readFileSync(file, "utf8"));
  if (!(key in plist)) process.exit(1);
  console.log(format === "json" ? JSON.stringify(plist[key]) : String(plist[key]));
' "$2" "$3" "\${@: -1}"
`;

// Each fake binary holds the libraries it links, one per line.
const fakeOtool = `#!/usr/bin/env bash
echo "$2:"
cat "$2"
`;

const CLEAN_PLIST = { CFBundleExecutable: 'flust', ITSAppUsesNonExemptEncryption: true };
const SYSTEM = '\t/usr/lib/libSystem.B.dylib (compatibility version 1.0.0)\n';
const XCTEST = '\t@rpath/XCTest.framework/XCTest (compatibility version 1.0.0)\n';

const ENTITLEMENTS = { 'com.apple.developer.family-controls': true };

// The parts of the project file that the script reads, as Expo's prebuild writes them.
function pbxproj({
  signed = ['flust/flust.entitlements', 'flust/flust.entitlements'] as (string | null)[],
  targets = ['com.apple.product-type.application'],
} = {}) {
  return [
    ...targets.map((type) => `\t\t\tproductType = "${type}";`),
    ...signed.flatMap((file) => [
      '\t\t\t\tPRODUCT_BUNDLE_IDENTIFIER = "org.fnyxgroup.flust";',
      ...(file === null ? [] : [`\t\t\t\tCODE_SIGN_ENTITLEMENTS = ${file};`]),
    ]),
    '',
  ].join('\n');
}

const PROJECT = 'ios/flust.xcodeproj/project.pbxproj';

const bash = execFileSync('bash', ['-c', 'command -v bash'], { encoding: 'utf8' }).trim();

let folder: string;
let app: string;

function write(file: string, content: string, mode = 0o644) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
  fs.chmodSync(path.join(folder, file), mode);
}

// A bin folder with the fakes and the tools the script needs, so that a missing one can be left
// out whatever the machine has.
function tools(without: string[] = []) {
  const bin = path.join(folder, `bin-${without.join('-') || 'all'}`);
  fs.mkdirSync(bin);
  for (const tool of ['bash', 'find', 'grep', 'basename', 'cat', 'sed']) {
    const found = execFileSync('bash', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim();
    fs.symlinkSync(found, path.join(bin, tool));
  }
  for (const [name, fake] of [
    ['plutil', fakePlutil],
    ['otool', fakeOtool],
  ] as const) {
    if (without.includes(name)) continue;
    fs.writeFileSync(path.join(bin, name), fake);
    fs.chmodSync(path.join(bin, name), 0o755);
  }
  return bin;
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ios-release-'));
  app = path.join(folder, 'flust.app');
  write('flust.app/Info.plist', JSON.stringify(CLEAN_PLIST));
  write('flust.app/flust', SYSTEM, 0o755);
  write('flust.app/Frameworks/hermes.framework/hermes', SYSTEM, 0o755);
  write('flust.app/Frameworks/libswift_Concurrency.dylib', SYSTEM, 0o755);
  write(PROJECT, pbxproj());
  write('ios/flust/flust.entitlements', JSON.stringify(ENTITLEMENTS));
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function check(without: string[] = [], args = [app, path.join(folder, 'ios')]) {
  const result = spawnSync(bash, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PATH: tools(without) },
  });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

describe('check-ios-release.sh', () => {
  it('passes a production app', () => {
    const { status, output } = check();

    expect(status).toBe(0);
    expect(output).toContain(
      'no URL scheme, encryption declared, no development client, no test code, no extension',
    );
    expect(output).toContain('the expected entitlements');
  });

  it('fails on a URL scheme', () => {
    write(
      'flust.app/Info.plist',
      JSON.stringify({ ...CLEAN_PLIST, CFBundleURLTypes: [{ CFBundleURLSchemes: ['flust'] }] }),
    );

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('registers URL schemes');
  });

  it.each([[false], [undefined]])('fails when the encryption key is %s', (value) => {
    write(
      'flust.app/Info.plist',
      JSON.stringify({ ...CLEAN_PLIST, ITSAppUsesNonExemptEncryption: value }),
    );

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('does not set ITSAppUsesNonExemptEncryption to true');
  });

  it.each(['EXDevLauncher.bundle', 'EXDevMenu.bundle'])(
    'fails on %s, of the development client',
    (bundle) => {
      fs.mkdirSync(path.join(app, bundle));

      const { status, errors } = check();

      expect(status).toBe(1);
      expect(errors).toContain(`ships ${bundle}`);
    },
  );

  it.each([
    'PlugIns/FlustBackup-Unit-Tests.xctest/FlustBackup-Unit-Tests',
    'Frameworks/XCTest.framework/XCTest',
    'Frameworks/XCTestCore.framework/XCTestCore',
    'Frameworks/libXCTestSwiftSupport.dylib',
  ])('fails on test code: %s', (file) => {
    write(`flust.app/${file}`, SYSTEM, 0o755);

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('ships test code');
    expect(errors).toContain(file.split('/').slice(0, 2).join('/'));
  });

  it.each(['flust', 'Frameworks/hermes.framework/hermes', 'Frameworks/libswift_Concurrency.dylib'])(
    'fails when %s links XCTest',
    (binary) => {
      write(`flust.app/${binary}`, SYSTEM + XCTEST, 0o755);

      const { status, errors } = check();

      expect(status).toBe(1);
      expect(errors).toContain(`${binary} links XCTest`);
    },
  );

  it.each(['otool', 'plutil'])('cannot check without %s', (tool) => {
    const { status, errors } = check([tool]);

    expect(status).toBe(2);
    expect(errors).toContain(`${tool} not found`);
  });

  it('cannot check an app without its executable named', () => {
    write('flust.app/Info.plist', JSON.stringify({ ITSAppUsesNonExemptEncryption: true }));

    const { status, errors } = check();

    expect(status).toBe(2);
    expect(errors).toContain('No CFBundleExecutable');
  });

  it.each(['PlugIns/Shield.appex', 'Extensions/Monitor.appex'])(
    'fails on an extension: %s',
    (at) => {
      write(`flust.app/${at}/Info.plist`, '{}');

      const { status, errors } = check();

      expect(status).toBe(1);
      expect(errors).toContain('ships an extension');
      expect(errors).toContain(at);
    },
  );

  it('expects the entitlements of app.json', () => {
    const expected = /^expected_entitlements='(.*)'$/m.exec(fs.readFileSync(script, 'utf8'))?.[1];
    expect(JSON.parse(expected ?? 'null')).toEqual(appJson.expo.ios.entitlements);
  });

  it.each([
    ['none', {}],
    ['Family Controls turned off', { 'com.apple.developer.family-controls': false }],
    ['one more', { ...ENTITLEMENTS, 'aps-environment': 'production' }],
    [
      'the usage data of Screen Time',
      { ...ENTITLEMENTS, 'com.apple.developer.family-controls.app-and-website-usage': true },
    ],
  ])('fails on other entitlements: %s', (_name, entitlements) => {
    write('ios/flust/flust.entitlements', JSON.stringify(entitlements));

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('does not hold exactly the expected entitlements');
  });

  it.each([
    ['no configuration', [null, null]],
    ['one configuration only', ['flust/flust.entitlements', null]],
  ])('fails when the project signs %s with the entitlements', (_name, signed) => {
    write(PROJECT, pbxproj({ signed }));

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('does not sign every configuration');
  });

  it('reads the entitlements of each configuration', () => {
    write(PROJECT, pbxproj({ signed: ['flust/flust.entitlements', 'flust/release.entitlements'] }));
    write('ios/flust/release.entitlements', '{}');

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('flust/release.entitlements does not hold');
  });

  it('fails on a project with an extension target', () => {
    write(
      PROJECT,
      pbxproj({
        targets: ['com.apple.product-type.application', 'com.apple.product-type.app-extension'],
      }),
    );

    const { status, errors } = check();

    expect(status).toBe(1);
    expect(errors).toContain('com.apple.product-type.app-extension');
  });

  it.each([
    ['the prebuilt project', () => fs.rmSync(path.join(folder, PROJECT))],
    ['its targets', () => write(PROJECT, '')],
    [
      'the entitlements it signs with',
      () => fs.rmSync(path.join(folder, 'ios/flust/flust.entitlements')),
    ],
    [
      'entitlements it can read',
      () => write('ios/flust/flust.entitlements', 'not a property list'),
    ],
    ['the ios folder', () => fs.rmSync(path.join(folder, 'ios'), { recursive: true })],
  ])('cannot check without %s', (_name, breakIt) => {
    breakIt();

    expect(check().status).toBe(2);
  });

  it('cannot check the app alone', () => {
    const { status, errors } = check([], [app]);

    expect(status).toBe(2);
    expect(errors).toContain('Usage:');
  });
});
