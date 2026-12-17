import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'argon2-ios-check.sh');

// Logs each call, one per line. Compiling writes an empty object; linking writes a program that
// prints the vectors and exits with $FAKE_VECTORS. $FAKE_BROKEN names a source that does not build.
const fakeCc = `#!/usr/bin/env bash
if [[ $1 == --version ]]; then echo "fake cc 1.0"; exit 0; fi
echo "$*" >> "$FAKE_LOG"
out=
compile=false
for ((i = 1; i <= $#; i++)); do
  [[ \${!i} == -c ]] && compile=true
  if [[ \${!i} == -o ]]; then j=$((i + 1)); out=\${!j}; fi
  [[ -n $FAKE_BROKEN && \${!i} == *"$FAKE_BROKEN" ]] && exit 1
done
if $compile; then
  : > "$out"
else
  printf '#!/usr/bin/env bash\\necho "RFC 9106, Argon2id: ok"\\nexit %s\\n' "\${FAKE_VECTORS:-0}" > "$out"
  chmod +x "$out"
fi
`;

const FILES = ['LICENSE', 'src/ref.c', 'src/blake2/blake2b.c', 'src/core.h'];

let folder: string;

function write(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'argon2-ios-check-'));
  write('bin/cc', fakeCc);
  fs.chmodSync(path.join(folder, 'bin', 'cc'), 0o755);
  write(
    'scripts/argon2.sh',
    `ARGON2_REPOSITORY=P-H-C/phc-winner-argon2\nARGON2_COMMIT=${'a'.repeat(40)}\nARGON2_FILES="${FILES.join(' ')}"\n`,
  );
  fs.copyFileSync(script, path.join(folder, 'scripts', 'argon2-ios-check.sh'));
  const sums = FILES.map((file) => {
    write(`modules/flust-backup/ios/argon2/${file}`, `${file}\n`);
    return `${createHash('sha256').update(`${file}\n`).digest('hex')}  ${file}\n`;
  });
  write('modules/flust-backup/ios/argon2.sha256', sums.join(''));
  write('modules/flust-backup/ios/argon2id.c', '');
  write('modules/flust-backup/check/argon2id_check.c', '');
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function check(env: Record<string, string> = {}) {
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'argon2-ios-check.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      CC: 'cc',
      FAKE_LOG: path.join(folder, 'calls.log'),
      ...env,
    },
  });
  const log = path.join(folder, 'calls.log');
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  return { status: result.status, output: result.stdout, errors: result.stderr, calls };
}

function callFor(calls: readonly string[], source: string): string {
  const found = calls.find((call) => call.includes(source));
  if (found === undefined) throw new Error(`${source} was not built`);
  return found;
}

describe('argon2-ios-check.sh', () => {
  it('builds the copy as upstream does and flust code with every warning, then runs the vectors', () => {
    const { status, output, calls } = check();

    expect(status).toBe(0);
    expect(output).toContain(`at ${'a'.repeat(40)}, built with fake cc 1.0`);
    expect(output).toContain('RFC 9106, Argon2id: ok');
    for (const source of ['argon2/src/ref.c', 'argon2/src/blake2/blake2b.c']) {
      expect(callFor(calls, source)).toMatch(
        /-DARGON2_NO_THREADS=1 .*-Wextra -Wno-type-limits -Werror/,
      );
    }
    for (const source of ['ios/argon2id.c', 'check/argon2id_check.c']) {
      expect(callFor(calls, source)).toMatch(/-std=c99 .*-DARGON2_NO_THREADS=1 .*-Wextra -Werror/);
      expect(callFor(calls, source)).not.toContain('-Wno-');
    }
    expect(callFor(calls, 'check/argon2id_check.c')).toContain('-DFLUST_ARGON2_REFERENCE');
    expect(calls.filter((call) => call.includes('core.h'))).toEqual([]);
    expect(calls).toHaveLength(5);
  });

  it('fails when a vector fails', () => {
    expect(check({ FAKE_VECTORS: '1' }).status).toBe(1);
  });

  it('builds nothing when the copy differs from its hashes', () => {
    write('modules/flust-backup/ios/argon2/src/ref.c', 'changed\n');
    const { status, errors, calls } = check();

    expect(status).toBe(2);
    expect(errors).toContain('run scripts/update-argon2.sh');
    expect(calls).toEqual([]);
  });

  it('cannot check when a file does not build', () => {
    const { status, errors } = check({ FAKE_BROKEN: 'argon2id.c' });

    expect(status).toBe(2);
    expect(errors).toContain('Cannot build modules/flust-backup/ios/argon2id.c.');
  });

  it('cannot check without a compiler', () => {
    const { status, errors } = check({ CC: path.join(folder, 'no-compiler') });

    expect(status).toBe(2);
    expect(errors).toContain('No C compiler');
  });
});
