import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'check-openssl-release.sh');

const fakeGh = `#!/usr/bin/env bash
[[ $* == *"repos/openssl/openssl/git/matching-refs/tags/openssl-3.5."* ]] || exit 1
[[ -z $FAKE_TAGS ]] || printf 'refs/tags/%s\\n' $FAKE_TAGS
exit "\${FAKE_STATUS:-0}"
`;
const fakeDate = `#!/usr/bin/env bash
echo "$FAKE_TODAY"
`;

let folder: string;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'openssl-check-'));
  fs.mkdirSync(path.join(folder, 'bin'));
  fs.mkdirSync(path.join(folder, 'scripts'));
  fs.writeFileSync(path.join(folder, 'bin', 'gh'), fakeGh, { mode: 0o755 });
  fs.writeFileSync(path.join(folder, 'bin', 'date'), fakeDate, { mode: 0o755 });
  fs.copyFileSync(script, path.join(folder, 'scripts', 'check-openssl-release.sh'));
  fs.writeFileSync(
    path.join(folder, 'scripts', 'openssl.sh'),
    'OPENSSL_VERSION=3.5.10\nOPENSSL_REPLACE_BY=2029-04-01\n',
  );
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function check(tags: string, env: Record<string, string> = {}) {
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'check-openssl-release.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      FAKE_TAGS: tags,
      FAKE_TODAY: '2026-12-02',
      ...env,
    },
  });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

describe('the weekly OpenSSL check', () => {
  it('passes while the pinned release is the newest, read as numbers', () => {
    expect(check('openssl-3.5.0 openssl-3.5.9 openssl-3.5.10')).toEqual({
      status: 0,
      output: 'OpenSSL 3.5.10 is the newest 3.5.\n',
      errors: '',
    });
  });

  it('fails on a newer release of the branch', () => {
    const { status, errors } = check('openssl-3.5.10 openssl-3.5.11');

    expect(status).toBe(1);
    expect(errors).toContain('OpenSSL 3.5.11 is out, and flust ships 3.5.10.');
    expect(errors).toContain('https://openssl-library.org/news/vulnerabilities-3.5/');
  });

  it('leaves pre-releases out', () => {
    expect(check('openssl-3.5.10 openssl-3.5.11-beta1').status).toBe(0);
  });

  it.each([
    ['2029-03-31', 0],
    ['2029-04-01', 1],
    ['2030-01-01', 1],
  ])('asks for the next branch from its date: %s', (today, status) => {
    expect(check('openssl-3.5.10', { FAKE_TODAY: today }).status).toBe(status);
  });

  it.each([
    ['no release', '', {}],
    ['only older releases', 'openssl-3.5.8 openssl-3.5.9', {}],
    ['a failing request', 'openssl-3.5.10', { FAKE_STATUS: '1' }],
  ])('cannot check on %s', (_name, tags, env) => {
    expect(check(tags, env).status).toBe(2);
  });
});

it('asks for the next branch one year before the end of 3.5 at the latest', () => {
  const pins = fs.readFileSync(path.join(__dirname, 'openssl.sh'), 'utf8');
  const version = /^OPENSSL_VERSION=(.*)$/m.exec(pins)?.[1];
  const replaceBy = /^OPENSSL_REPLACE_BY=(.*)$/m.exec(pins)?.[1];

  expect(version).toMatch(/^3\.5\.\d+$/);
  expect(Date.parse(replaceBy ?? '')).toBeLessThanOrEqual(Date.UTC(2029, 3, 8));
});
