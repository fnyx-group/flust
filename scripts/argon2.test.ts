import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// The reference Argon2 code copied into the iOS pod changes only through scripts/update-argon2.sh
// and a reviewed pull request (docs/decisions/0062-ios-argon2id.md).
const root = path.join(__dirname, '..');
const ios = path.join(root, 'modules', 'flust-backup', 'ios');
const copy = path.join(ios, 'argon2');

function pin(name: string): string {
  const pins = fs.readFileSync(path.join(__dirname, 'argon2.sh'), 'utf8');
  const value = new RegExp(`^${name}=(.*)$`, 'm').exec(pins)?.[1];
  if (value === undefined) throw new Error(`No ${name} in scripts/argon2.sh`);
  return value.replace(/^"(.*)"$/, '$1');
}

// The lines of modules/flust-backup/ios/argon2.sha256, as sha256sum writes them.
function pinnedHashes(): Map<string, string> {
  const lines = fs
    .readFileSync(path.join(ios, 'argon2.sha256'), 'utf8')
    .split('\n')
    .filter((line) => line !== '');
  return new Map(
    lines.map((line) => {
      const match = /^([0-9a-f]{64}) {2}(\S+)$/.exec(line);
      if (match === null) throw new Error(`Not a sha256sum line: ${line}`);
      return [match[2] ?? '', match[1] ?? ''];
    }),
  );
}

function copiedFiles(): string[] {
  return fs
    .readdirSync(copy, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(copy, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'))
    .sort();
}

function sha256(file: string): string {
  return createHash('sha256')
    .update(fs.readFileSync(path.join(copy, file)))
    .digest('hex');
}

describe('the copy of the reference Argon2 code', () => {
  it('pins a full commit of the reference repository', () => {
    expect(pin('ARGON2_REPOSITORY')).toBe('P-H-C/phc-winner-argon2');
    expect(pin('ARGON2_COMMIT')).toMatch(/^[0-9a-f]{40}$/);
  });

  it('pins the hash of each file of the list, and of nothing else', () => {
    const listed = pin('ARGON2_FILES').split(' ');

    expect([...pinnedHashes().keys()]).toEqual(listed);
    expect(listed).toEqual(expect.arrayContaining(['LICENSE', 'include/argon2.h', 'src/ref.c']));
    expect(listed).not.toContain('src/opt.c');
  });

  it('holds exactly the pinned files', () => {
    expect(copiedFiles()).toEqual([...pinnedHashes().keys()].sort());
  });

  it('holds them unchanged', () => {
    const changed = [...pinnedHashes()]
      .filter(([file, hash]) => fs.existsSync(path.join(copy, file)) && sha256(file) !== hash)
      .map(([file]) => file);

    expect(changed).toEqual([]);
  });
});

// The Swift of iOS and the Kotlin of Android call the same function, and the check of
// modules/flust-backup/check builds against either header.
it('gives flust_argon2id the same signature on iOS and Android', () => {
  function declaration(file: string): string {
    const header = fs.readFileSync(path.join(root, file), 'utf8');
    const found = /^int flust_argon2id\([^;]*\);/m.exec(header)?.[0];
    if (found === undefined) throw new Error(`No flust_argon2id in ${file}`);
    return found.replace(/\s+/g, ' ');
  }

  expect(declaration('modules/flust-backup/ios/argon2id.h')).toBe(
    declaration('modules/flust-backup/android/src/main/cpp/argon2id.h'),
  );
});
