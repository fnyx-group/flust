// Writes the third-party notices the Licenses screen shows, from what a release build really
// ships (docs/decisions/0043-third-party-licenses.md): on Android, the packages in the JavaScript
// bundle's source map, the Gradle release runtime classpath and the native libraries of the APK;
// on iOS, the packages in the iOS bundle's source map and the pods of the Podfile.lock. Each
// platform has its own file. Fails, and lists why, on a dependency without a license text or under
// a license not allowed. With --check, fails when the committed file differs instead of writing
// it. --output writes the file elsewhere, also with --check, so that CI can keep what it built.
//
//   node scripts/build-licenses.ts --sourcemap <map> --android-report <json> --apk <apk>
//     [--check] [--output <file>]
//   node scripts/build-licenses.ts --platform ios --sourcemap <map> --podfile-lock <lock>
//     [--check] [--output <file>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

import {
  Collector,
  type AndroidReport,
  type ApkContents,
  type IosConfig,
  type NativeConfig,
  type Overrides,
  type PnpmLicenses,
} from './licenses/collect.ts';
import { assemble, type Shipped } from './licenses/notices.ts';
import { parsePodfileLock } from './licenses/podfile-lock.ts';

const root = path.join(import.meta.dirname, '..');
const licenses = path.join(root, 'licenses');

const USAGE = `Usage: node scripts/build-licenses.ts --sourcemap <map> --android-report <json> --apk <apk> [--check] [--output <file>]
       node scripts/build-licenses.ts --platform ios --sourcemap <map> --podfile-lock <lock> [--check] [--output <file>]`;

const { values } = parseArgs({
  options: {
    platform: { type: 'string', default: 'android' },
    sourcemap: { type: 'string' },
    'android-report': { type: 'string' },
    apk: { type: 'string' },
    'podfile-lock': { type: 'string' },
    check: { type: 'boolean', default: false },
    output: { type: 'string' },
  },
});

const { platform, sourcemap } = values;
if ((platform !== 'android' && platform !== 'ios') || sourcemap === undefined) {
  console.error(USAGE);
  process.exit(2);
}
const committed = path.join(
  root,
  'src',
  'features',
  'settings',
  `third-party-licenses.${platform}.json`,
);

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

// The native libraries of the APK, without the ABI since every ABI ships the same ones, and its
// notice files, which Apache-2.0 asks to keep with the work.
function apkContents(file: string): ApkContents {
  const entries = execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' }).split('\n');
  const libraries = entries.filter((entry) => /^lib\/[^/]+\/[^/]+\.so$/.test(entry));
  return {
    libraries: [...new Set(libraries.map((entry) => path.basename(entry)))].sort(),
    notices: entries.filter((entry) => /(^|\/)NOTICE(\.[a-z]+)?$/i.test(entry)).sort(),
  };
}

function pnpmLicenses(): PnpmLicenses {
  const json = execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(json) as PnpmLicenses;
}

const collector = new Collector(
  root,
  path.join(licenses, 'texts'),
  readJson<Overrides>(path.join(licenses, 'overrides.json')),
  pnpmLicenses(),
);
const sources = readJson<{ sources: string[] }>(sourcemap).sources;

function android(): Shipped[] {
  const androidReport = values['android-report'];
  const { apk } = values;
  if (androidReport === undefined || apk === undefined) {
    console.error(USAGE);
    process.exit(2);
  }
  return collector.android(
    readJson<AndroidReport>(androidReport),
    readJson<NativeConfig>(path.join(licenses, 'native.json')),
    apkContents(apk),
  );
}

function ios(): Shipped[] {
  const lock = values['podfile-lock'];
  if (lock === undefined) {
    console.error(USAGE);
    process.exit(2);
  }
  return collector.ios(
    parsePodfileLock(fs.readFileSync(lock, 'utf8')),
    readJson<IosConfig>(path.join(licenses, 'ios.json')),
    path.dirname(path.resolve(lock)),
  );
}

const shipped = [...collector.bundled(sources), ...(platform === 'android' ? android() : ios())];
const { notices, problems } = assemble(shipped);
problems.push(
  ...collector.problems,
  ...collector
    .unusedOverrides(platform === 'android' ? ['maven'] : [])
    .map((key) => `${key}: override matches no shipped dependency`),
);

if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}

const json = `${JSON.stringify(notices, null, 2)}\n`;
const output = values.output === undefined ? committed : path.resolve(values.output);
if (values.check) {
  if (values.output !== undefined) {
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.writeFileSync(output, json);
  }
  const current = fs.existsSync(committed) ? fs.readFileSync(committed, 'utf8') : '';
  if (current !== json) {
    const update = platform === 'android' ? 'update-licenses.sh' : 'update-ios-licenses.sh';
    console.error(
      `${path.relative(root, committed)} is out of date: run scripts/${update} and commit it.`,
    );
    process.exit(1);
  }
  console.log(`${notices.libraries.length} libraries, up to date.`);
} else {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, json);
  console.log(`${notices.libraries.length} libraries written to ${path.relative(root, output)}.`);
}
