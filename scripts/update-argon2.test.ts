import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'update-argon2.sh');
const OLD = 'a'.repeat(40);
const NEW = 'b'.repeat(40);

// Serves the files of $FAKE_UPSTREAM/<commit>/ at their raw URLs, and fails as curl -f does on any
// other.
const fakeCurl = `#!/usr/bin/env bash
out=
url=
while [[ $# -gt 0 ]]; do
  case $1 in
    -o) out=$2; shift 2 ;;
    -*) shift ;;
    *) url=$1; shift ;;
  esac
done
prefix=https://raw.githubusercontent.com/P-H-C/phc-winner-argon2/
[[ $url == "$prefix"* ]] || exit 22
file=$FAKE_UPSTREAM/\${url#"$prefix"}
[[ -f $file ]] || exit 22
cp "$file" "$out"
`;

// Names master as the default branch, and compares a commit with it as $FAKE_COMPARE says.
const fakeGh = `#!/usr/bin/env bash
case "$*" in
  "api repos/P-H-C/phc-winner-argon2 --jq .default_branch") echo master ;;
  "api repos/P-H-C/phc-winner-argon2/compare/"*"...master --jq .status")
    echo "$FAKE_COMPARE"
    exit "\${FAKE_COMPARE_STATUS:-0}" ;;
  *) exit 1 ;;
esac
`;

let folder: string;

function write(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
}

function read(file: string): string {
  return fs.readFileSync(path.join(folder, file), 'utf8');
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'argon2-update-'));
  write('bin/curl', fakeCurl);
  fs.chmodSync(path.join(folder, 'bin', 'curl'), 0o755);
  write('bin/gh', fakeGh);
  fs.chmodSync(path.join(folder, 'bin', 'gh'), 0o755);
  write(
    'scripts/argon2.sh',
    `ARGON2_REPOSITORY=P-H-C/phc-winner-argon2\nARGON2_COMMIT=${OLD}\nARGON2_FILES="LICENSE src/ref.c"\n`,
  );
  fs.copyFileSync(script, path.join(folder, 'scripts', 'update-argon2.sh'));
  write('modules/flust-backup/ios/argon2/LICENSE', 'old license\n');
  write('modules/flust-backup/ios/argon2/src/ref.c', 'old code\n');
  write('modules/flust-backup/ios/argon2.sha256', 'old hashes\n');
  write(`upstream/${NEW}/LICENSE`, 'new license\n');
  write(`upstream/${NEW}/src/ref.c`, 'new code\n');
  write(`upstream/${NEW}/src/opt.c`, 'not on the list\n');
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function update(...args: string[]) {
  return updateWith({}, ...args);
}

function updateWith(env: Record<string, string>, ...args: string[]) {
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'update-argon2.sh'), ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      FAKE_UPSTREAM: path.join(folder, 'upstream'),
      FAKE_COMPARE: 'ahead',
      ...env,
    },
  });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

describe('update-argon2.sh', () => {
  it('copies the files of the list at the commit, then pins their hashes and the commit', () => {
    write('modules/flust-backup/ios/argon2/src/gone.c', 'a file no longer on the list\n');
    const { status, output } = update(NEW);

    expect(status).toBe(0);
    expect(output).toContain(`Copied 2 files of P-H-C/phc-winner-argon2 at ${NEW}.`);
    expect(read('modules/flust-backup/ios/argon2/LICENSE')).toBe('new license\n');
    expect(read('modules/flust-backup/ios/argon2/src/ref.c')).toBe('new code\n');
    expect(fs.existsSync(path.join(folder, 'modules/flust-backup/ios/argon2/src/gone.c'))).toBe(
      false,
    );
    expect(fs.existsSync(path.join(folder, 'modules/flust-backup/ios/argon2/src/opt.c'))).toBe(
      false,
    );
    expect(read('modules/flust-backup/ios/argon2.sha256')).toBe(
      `${sha256('new license\n')}  LICENSE\n${sha256('new code\n')}  src/ref.c\n`,
    );
    expect(read('scripts/argon2.sh')).toContain(`\nARGON2_COMMIT=${NEW}\n`);
    expect(fs.existsSync(path.join(folder, 'scripts', 'argon2.sh.bak'))).toBe(false);
  });

  it('takes the head of the default branch', () => {
    expect(updateWith({ FAKE_COMPARE: 'identical' }, NEW).status).toBe(0);
    expect(read('scripts/argon2.sh')).toContain(`\nARGON2_COMMIT=${NEW}\n`);
  });

  // GitHub serves the commits of a fork at the raw URLs of the repository it was forked from.
  it.each(['diverged', 'behind'])(
    'changes nothing for a commit off the default branch, compared: %s',
    (compared) => {
      const { status, errors } = updateWith({ FAKE_COMPARE: compared }, NEW);

      expect(status).toBe(2);
      expect(errors).toContain(
        `${NEW} is not on the branch master of P-H-C/phc-winner-argon2 (compared: ${compared})`,
      );
      expect(read('modules/flust-backup/ios/argon2/src/ref.c')).toBe('old code\n');
      expect(read('scripts/argon2.sh')).toContain(`ARGON2_COMMIT=${OLD}`);
    },
  );

  it('changes nothing when the comparison cannot be read', () => {
    expect(updateWith({ FAKE_COMPARE_STATUS: '1' }, NEW).status).toBe(2);
    expect(read('scripts/argon2.sh')).toContain(`ARGON2_COMMIT=${OLD}`);
  });

  it('changes nothing when a file of the list is missing at the commit', () => {
    fs.rmSync(path.join(folder, 'upstream', NEW, 'src', 'ref.c'));
    const { status, errors } = update(NEW);

    expect(status).toBe(2);
    expect(errors).toContain(`Cannot fetch src/ref.c at ${NEW}.`);
    expect(read('modules/flust-backup/ios/argon2/src/ref.c')).toBe('old code\n');
    expect(read('modules/flust-backup/ios/argon2.sha256')).toBe('old hashes\n');
    expect(read('scripts/argon2.sh')).toContain(`ARGON2_COMMIT=${OLD}`);
  });

  it('refuses an empty file', () => {
    write(`upstream/${NEW}/LICENSE`, '');

    expect(update(NEW).status).toBe(2);
    expect(read('modules/flust-backup/ios/argon2/LICENSE')).toBe('old license\n');
  });

  it.each([[[]], [['master']], [['abc123']], [[NEW, NEW]]])(
    'asks for one full commit: %j',
    (args) => {
      const { status, errors } = update(...args);

      expect(status).toBe(2);
      expect(errors).toContain('Usage:');
    },
  );
});
