import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'backup-ios-check.sh');

// Logs each call, one per line. $FAKE_BROKEN names a source that does not build.
const fakeCc = `#!/usr/bin/env bash
echo "cc $*" >> "$FAKE_LOG"
out=
for ((i = 1; i <= $#; i++)); do
  if [[ \${!i} == -o ]]; then j=$((i + 1)); out=\${!j}; fi
  [[ -n $FAKE_BROKEN && \${!i} == *"$FAKE_BROKEN" ]] && exit 1
done
: > "$out"
`;

// Writes a program that copies its standard input to $FAKE_INPUT, prints a check and exits with
// $FAKE_CHECKS.
const fakeSwiftc = `#!/usr/bin/env bash
if [[ $1 == --version ]]; then echo "fake swiftc 6.0"; exit 0; fi
echo "swiftc $*" >> "$FAKE_LOG"
out=
for ((i = 1; i <= $#; i++)); do
  if [[ \${!i} == -o ]]; then j=$((i + 1)); out=\${!j}; fi
  [[ -n $FAKE_BROKEN && \${!i} == *"$FAKE_BROKEN" ]] && exit 1
done
printf '#!/usr/bin/env bash\\ncat > "$FAKE_INPUT"\\necho "Stored vector of 1 bytes: ok"\\nexit %s\\n' "\${FAKE_CHECKS:-0}" > "$out"
chmod +x "$out"
`;

const FILES = ['LICENSE', 'src/ref.c', 'src/blake2/blake2b.c', 'src/core.h'];
const SWIFT = [
  'BackupFormat.swift',
  'Argon2id.swift',
  'Argon2idNative.swift',
  'BackupCipher.swift',
];

let folder: string;

function write(file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  fs.writeFileSync(path.join(folder, file), content);
}

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-ios-check-'));
  write('bin/cc', fakeCc);
  write('bin/swiftc', fakeSwiftc);
  fs.chmodSync(path.join(folder, 'bin', 'cc'), 0o755);
  fs.chmodSync(path.join(folder, 'bin', 'swiftc'), 0o755);
  write('scripts/argon2.sh', `ARGON2_FILES="${FILES.join(' ')}"\n`);
  fs.copyFileSync(script, path.join(folder, 'scripts', 'backup-ios-check.sh'));
  for (const file of FILES) write(`modules/flust-backup/ios/argon2/${file}`, '');
  for (const file of [...SWIFT, 'FlustBackupModule.swift', 'argon2id.c', 'argon2id.h']) {
    write(`modules/flust-backup/ios/${file}`, '');
  }
  write('modules/flust-backup/check/backup_check.swift', '');
  write('test/fixtures/backup-format.tsv', 'stored\t1\t00\n');
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function check(env: Record<string, string> = {}) {
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'backup-ios-check.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      CC: 'cc',
      SWIFTC: 'swiftc',
      FAKE_LOG: path.join(folder, 'calls.log'),
      FAKE_INPUT: path.join(folder, 'input.tsv'),
      ...env,
    },
  });
  const log = path.join(folder, 'calls.log');
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
  return { status: result.status, output: result.stdout, errors: result.stderr, calls };
}

describe('backup-ios-check.sh', () => {
  it('builds the format with the C of the pod, then runs it on the vectors', () => {
    const { status, output, calls } = check();

    expect(status).toBe(0);
    expect(output).toContain('built with fake swiftc 6.0');
    expect(output).toContain('Stored vector of 1 bytes: ok');
    expect(fs.readFileSync(path.join(folder, 'input.tsv'), 'utf8')).toBe('stored\t1\t00\n');

    const c = calls.filter((call) => call.startsWith('cc '));
    expect(c).toHaveLength(3);
    for (const call of c) expect(call).toContain('-DARGON2_NO_THREADS=1');
    expect(c.find((call) => call.includes('ios/argon2id.c'))).not.toContain('-Wno-');

    const swift = calls.filter((call) => call.startsWith('swiftc '));
    expect(swift).toHaveLength(1);
    const [build] = swift;
    expect(build).toMatch(/-swift-version 5 .*-warnings-as-errors -parse-as-library/);
    expect(build).toContain('-import-objc-header');
    for (const file of SWIFT) expect(build).toContain(`ios/${file}`);
    expect(build).toContain('check/backup_check.swift');
    expect(build).toContain('flust-argon2id.o');
    expect(build).not.toContain('FlustBackupModule.swift');
  });

  it('fails when a check fails', () => {
    expect(check({ FAKE_CHECKS: '1' }).status).toBe(1);
  });

  it('cannot check when the Swift does not build', () => {
    const { status, errors } = check({ FAKE_BROKEN: 'backup_check.swift' });

    expect(status).toBe(2);
    expect(errors).toContain('Cannot build the Swift of the backup format.');
  });

  it('cannot check when the C does not build', () => {
    const { status, errors, calls } = check({ FAKE_BROKEN: 'argon2id.c' });

    expect(status).toBe(2);
    expect(errors).toContain('Cannot build modules/flust-backup/ios/argon2id.c.');
    expect(calls.filter((call) => call.startsWith('swiftc '))).toEqual([]);
  });

  it('cannot check without a Swift compiler', () => {
    const { status, errors } = check({ SWIFTC: path.join(folder, 'no-compiler') });

    expect(status).toBe(2);
    expect(errors).toContain('No Swift compiler');
  });
});
