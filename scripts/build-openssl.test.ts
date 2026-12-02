import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'build-openssl.sh');
const ndk = '27.1.12297006';

// OpenSSL replaced by a source that builds a file naming its version, its target and the time it was
// given, and the NDK by a readelf that reads the build ID from it.
const fakeConfigure = `#!/bin/sh
echo "$1" > target
printf 'caller: %s\\n' "$CALLER_VARIABLE" > environment
`;
const fakeMakefile = [
  'build_generated:',
  '\tmkdir -p include/openssl',
  '\tcp target include/openssl/configuration.h',
  'libcrypto.so:',
  '\tprintf \'OpenSSL 3.5.10 1 Dec 2026\\n%s %s\\n\' "$$(cat target)" "$$SOURCE_DATE_EPOCH" > libcrypto.so',
  '\tcat environment >> libcrypto.so',
  '',
].join('\n');
const fakeReadelf = `#!/bin/sh
echo "    Build ID: $(sed -n 2p "$3" | sha1sum | cut -c 1-40)"
`;
// Copies the file the test serves at that name, and logs what was asked.
const fakeCurl = `#!/usr/bin/env bash
while [[ $# -gt 0 ]]; do
  case $1 in
    -o) output=$2; shift ;;
    http*) url=$1 ;;
  esac
  shift
done
echo "$url" >> "$SERVED/log"
cp "$SERVED/$(basename "$url")" "$output"
`;

let folder: string;
let served: string;
let root: string;
let sdk: string;
let gnupg: string;
let signingKey: string;

function write(file: string, content: string, mode = 0o644) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, { mode });
}

function sha256(file: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function gpg(...args: string[]): string {
  return execFileSync('gpg', ['--homedir', gnupg, '--batch', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

function newKey(name: string): string {
  gpg('--passphrase', '', '--quick-generate-key', name, 'ed25519', 'sign', 'never');
  const listed = gpg('--list-keys', '--with-colons', `=${name}`);
  return /^fpr:+([0-9A-F]{40}):/m.exec(listed)?.[1] ?? '';
}

const tarball = () => path.join(served, 'openssl-3.5.10.tar.gz');

function sign(key: string) {
  fs.rmSync(`${tarball()}.asc`, { force: true });
  gpg('--local-user', key, '--armor', '--detach-sign', '--output', `${tarball()}.asc`, tarball());
}

function pin(values: Record<string, string>) {
  const pins = {
    OPENSSL_VERSION: '3.5.10',
    OPENSSL_REVISION: '1',
    OPENSSL_SOURCE_SHA256: sha256(tarball()),
    OPENSSL_SIGNER: signingKey,
    OPENSSL_SOURCE_DATE_EPOCH: '1796083200',
    OPENSSL_NDK: ndk,
    OPENSSL_PACKAGE_SHA256: '',
    ...values,
  };
  write(
    path.join(root, 'scripts', 'openssl.sh'),
    Object.entries(pins)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(''),
  );
}

function run(args: readonly string[] = [], env: Record<string, string> = {}) {
  const result = spawnSync('bash', [path.join(root, 'scripts', 'build-openssl.sh'), ...args], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      ANDROID_HOME: sdk,
      SERVED: served,
      ...env,
    },
  });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

function recorded(output: string): Record<string, string> {
  return Object.fromEntries(
    [...output.matchAll(/^(OPENSSL_\w+)=(.*)$/gm)].map((match) => [match[1], match[2]]),
  );
}

const packageFile = () =>
  path.join(
    root,
    '.openssl/repository/org/fnyxgroup/thirdparty/openssl/3.5.10-1/openssl-3.5.10-1.aar',
  );

const downloads = () => fs.readFileSync(path.join(served, 'log'), 'utf8').trim().split('\n');

beforeAll(() => {
  gnupg = fs.mkdtempSync(path.join(os.tmpdir(), 'gpg-'));
  signingKey = newKey('Signer <signer@example.com>');
});

afterAll(() => {
  spawnSync('gpgconf', ['--homedir', gnupg, '--kill', 'all']);
  fs.rmSync(gnupg, { recursive: true, force: true });
});

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'openssl-build-'));
  served = path.join(folder, 'served');
  root = path.join(folder, 'repo');
  sdk = path.join(folder, 'sdk');
  fs.mkdirSync(served);
  write(path.join(folder, 'bin', 'curl'), fakeCurl, 0o755);
  write(
    path.join(sdk, 'ndk', ndk, 'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf'),
    fakeReadelf,
    0o755,
  );
  const source = path.join(folder, 'source', 'openssl-3.5.10');
  write(path.join(source, 'Configure'), fakeConfigure, 0o755);
  write(path.join(source, 'Makefile'), fakeMakefile);
  write(path.join(source, 'LICENSE.txt'), 'license\n');
  execFileSync('tar', ['-czf', tarball(), '-C', path.dirname(source), 'openssl-3.5.10']);
  sign(signingKey);
  fs.writeFileSync(path.join(served, 'pubkeys.asc'), gpg('--armor', '--export'));
  write(path.join(root, 'scripts', 'build-openssl.sh'), fs.readFileSync(script, 'utf8'), 0o755);
  pin({});
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

describe('the OpenSSL build', () => {
  it('records the hashes of a signed source, then builds the same package', () => {
    const record = run(['--record']);
    expect(record.status).toBe(0);
    const values = recorded(record.output);
    expect(Object.keys(values)).toEqual([
      'OPENSSL_PACKAGE_SHA256',
      'OPENSSL_BUILD_ID_ARMEABI_V7A',
      'OPENSSL_BUILD_ID_ARM64_V8A',
      'OPENSSL_BUILD_ID_X86',
      'OPENSSL_BUILD_ID_X86_64',
    ]);

    pin(values);
    expect(run()).toMatchObject({ status: 0, errors: '' });
    expect(sha256(packageFile())).toBe(values.OPENSSL_PACKAGE_SHA256);
  });

  it('gives the same bytes whatever the caller sets', () => {
    const first = recorded(run(['--record']).output);
    const second = recorded(
      run(['--record'], {
        CALLER_VARIABLE: 'set',
        CFLAGS: '-O0',
        TZ: 'Asia/Tokyo',
        LC_ALL: 'C',
        TMPDIR: fs.mkdtempSync(path.join(folder, 'a-longer-temporary-folder-')),
      }).output,
    );

    expect(second).toEqual(first);
  });

  it('holds the library, headers and settings of each ABI, and nothing else', () => {
    pin(recorded(run(['--record']).output));
    run();
    const files = execFileSync('unzip', ['-Z1', packageFile()], { encoding: 'utf8' });
    const abis = ['arm64-v8a', 'armeabi-v7a', 'x86', 'x86_64'];

    expect(files.trim().split('\n')).toEqual([
      'AndroidManifest.xml',
      'META-INF/LICENSE.txt',
      ...abis.flatMap((abi) =>
        ['abi.json', 'include/openssl/configuration.h', 'libcrypto.so'].map(
          (file) => `prefab/modules/crypto/libs/android.${abi}/${file}`,
        ),
      ),
      'prefab/modules/crypto/module.json',
      'prefab/prefab.json',
    ]);
    const header = execFileSync('unzip', [
      '-p',
      packageFile(),
      'prefab/modules/crypto/libs/android.x86/include/openssl/configuration.h',
    ]);
    expect(String(header)).toBe('android-x86\n');
  });

  it('does nothing when the pinned package is there', () => {
    pin(recorded(run(['--record']).output));
    run();
    const before = downloads().length;

    expect(run([], { ANDROID_HOME: '' })).toMatchObject({
      status: 0,
      output: 'OpenSSL 3.5.10 is already built.\n',
    });
    expect(downloads()).toHaveLength(before);
  });

  it('builds again over a package that was changed', () => {
    pin(recorded(run(['--record']).output));
    run();
    const good = sha256(packageFile());
    fs.appendFileSync(packageFile(), 'changed');

    expect(run().status).toBe(0);
    expect(sha256(packageFile())).toBe(good);
  });

  it('refuses a package with another hash than the pinned one, and keeps none', () => {
    pin({ OPENSSL_PACKAGE_SHA256: '0'.repeat(64) });
    const { status, errors } = run();

    expect(status).toBe(1);
    expect(errors).toContain(`not ${'0'.repeat(64)}.`);
    expect(fs.existsSync(packageFile())).toBe(false);
  });

  it('refuses a source with another hash, and keeps none of it', () => {
    pin({ OPENSSL_PACKAGE_SHA256: '0'.repeat(64) });
    fs.appendFileSync(tarball(), 'changed');
    const { status, errors } = run();

    expect(status).toBe(1);
    expect(errors).toContain('The source of OpenSSL 3.5.10 has the SHA-256');
    expect(fs.existsSync(path.join(root, '.openssl', 'openssl-3.5.10.tar.gz'))).toBe(false);
  });

  it('refuses a source that is not the pinned version', () => {
    const source = path.join(folder, 'source', 'openssl-3.5.10');
    write(path.join(source, 'Makefile'), fakeMakefile.replace('OpenSSL 3.5.10', 'OpenSSL 3.5.9'));
    execFileSync('tar', ['-czf', tarball(), '-C', path.dirname(source), 'openssl-3.5.10']);
    pin({ OPENSSL_PACKAGE_SHA256: '0'.repeat(64) });

    expect(run()).toMatchObject({
      status: 1,
      errors: expect.stringContaining('is not OpenSSL 3.5.10.'),
    });
  });

  it.each([
    ['a wrong argument', ['--other'], {}, 'Usage:'],
    ['no package hash', [], {}, 'pins no package hash'],
    ['no NDK', ['--record'], { ANDROID_HOME: '/nonexistent' }, `NDK ${ndk} for Linux not found`],
  ])('cannot run with %s', (_name, args, env, message) => {
    const { status, errors } = run(args, env);

    expect(status).toBe(2);
    expect(errors).toContain(message);
  });

  it('shows why a build fails', () => {
    write(
      path.join(folder, 'source', 'openssl-3.5.10', 'Makefile'),
      'build_generated:\n\t@echo broken >&2; false\n',
    );
    execFileSync('tar', ['-czf', tarball(), '-C', path.join(folder, 'source'), 'openssl-3.5.10']);
    pin({ OPENSSL_PACKAGE_SHA256: '0'.repeat(64) });
    const { status, errors } = run();

    expect(status).toBe(2);
    expect(errors).toContain('broken');
    expect(errors).toContain('does not build for armeabi-v7a');
  });
});

describe('the OpenSSL signature', () => {
  it('is read from the official addresses, and builds nothing', () => {
    expect(run(['--signature'], { ANDROID_HOME: '' })).toMatchObject({
      status: 0,
      output: `OpenSSL 3.5.10 is signed by ${signingKey}.\n`,
    });
    const release = 'https://github.com/openssl/openssl/releases/download/openssl-3.5.10';
    expect(downloads()).toEqual([
      `${release}/openssl-3.5.10.tar.gz`,
      `${release}/openssl-3.5.10.tar.gz.asc`,
      'https://openssl-library.org/source/pubkeys.asc',
    ]);
  });

  it('is refused from another key of the same file', () => {
    const other = newKey(`Other ${Date.now()} <other@example.com>`);
    sign(other);
    fs.writeFileSync(path.join(served, 'pubkeys.asc'), gpg('--armor', '--export'));

    for (const mode of ['--signature', '--record']) {
      const { status, errors } = run([mode]);
      expect(status).toBe(1);
      expect(errors).toContain(`is signed by ${other}, not by ${signingKey}.`);
    }
  });

  it('is refused from a key that is not published', () => {
    sign(newKey(`Unknown ${Date.now()} <unknown@example.com>`));
    fs.writeFileSync(path.join(served, 'pubkeys.asc'), gpg('--armor', '--export', signingKey));

    expect(run(['--signature'])).toMatchObject({
      status: 1,
      errors: expect.stringContaining('does not match its source'),
    });
  });

  it('is refused on a source changed after it, even when its hash is pinned', () => {
    fs.appendFileSync(tarball(), 'changed');
    pin({});

    expect(run(['--signature'])).toMatchObject({
      status: 1,
      errors: expect.stringContaining('does not match its source'),
    });
  });
});
