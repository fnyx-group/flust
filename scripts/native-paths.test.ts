import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');

// The paths of a pull request that start the Android build of native.yml.
function patterns(): RegExp[] {
  const block = /\n    paths:\n((?: {6}- .+\n)+)/.exec(read('.github/workflows/native.yml'))?.[1];
  if (block === undefined) throw new Error('No paths in native.yml');
  return block
    .trim()
    .split('\n')
    .map((line) => line.replace(/^\s*- /, '').replaceAll("'", ''))
    .map((glob) => {
      const parts = glob.split(/(\*\*|\*)/).map((part) => {
        if (part === '**') return '.*';
        return part === '*' ? '[^/]*' : part.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
      });
      return new RegExp(`^${parts.join('')}$`);
    });
}

const starts = (file: string) => patterns().some((pattern) => pattern.test(file));

// The files of scripts/ that these name, and that the build or its check runs.
const RUN_BY = [
  '.github/actions/android-release/action.yml',
  'scripts/check-android-release.sh',
  'scripts/build-openssl.sh',
];
function scripts(): string[] {
  const named = RUN_BY.flatMap((file) => [
    ...read(file).matchAll(/(?:scripts|\$script_dir)\/([\w.-]+\.(?:sh|awk|ts))/g),
  ]).map((match) => `scripts/${match[1] ?? ''}`);
  return [...new Set(named)].filter((file) => fs.existsSync(path.join(root, file)));
}

// Used by hand for a release, not by the build of a pull request.
const NOT_BUILT = ['scripts/build-android-bundle.sh'];

it('starts the Android build for every script that it runs', () => {
  expect(scripts()).toEqual(
    expect.arrayContaining(['scripts/openssl.sh', 'scripts/vpn-services.awk']),
  );
  expect(scripts().filter((file) => !starts(file) && !NOT_BUILT.includes(file))).toEqual([]);
});

it('starts it for what app.json puts in the app', () => {
  const files = [...read('app.json').matchAll(/"\.\/([^"]+)"/g)].map((match) => match[1] ?? '');
  expect(files.length).toBeGreaterThan(5);
  expect(files.filter((file) => !starts(file))).toEqual([]);
});
