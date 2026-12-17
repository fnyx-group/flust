import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const script = path.join(__dirname, 'check-argon2-upstream.sh');
const PINNED = 'f57e61e19229e23c4445b85494dbf7c07de721cb';
const LATER = 'c'.repeat(40);

// Answers the three GitHub requests as gh api --jq would print them, and fails on any other.
const fakeGh = `#!/usr/bin/env bash
case "$*" in
  "api repos/P-H-C/phc-winner-argon2 --jq .default_branch") echo master ;;
  "api repos/P-H-C/phc-winner-argon2/commits/master --jq .sha") echo "$FAKE_HEAD" ;;
  "api --paginate repos/P-H-C/phc-winner-argon2/security-advisories --jq .[].ghsa_id")
    [[ -z $FAKE_ADVISORIES ]] || printf '%s\\n' $FAKE_ADVISORIES
    exit "\${FAKE_ADVISORIES_STATUS:-0}" ;;
  *) exit 1 ;;
esac
`;
// Prints $FAKE_OSV when it is asked about the pinned commit.
const fakeCurl = `#!/usr/bin/env bash
[[ $* == *"https://api.osv.dev/v1/query"* && $* == *'{"commit": "${PINNED}"}'* ]] || exit 22
printf '%s' "$FAKE_OSV"
exit "\${FAKE_OSV_STATUS:-0}"
`;

let folder: string;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'argon2-upstream-'));
  fs.mkdirSync(path.join(folder, 'bin'));
  fs.mkdirSync(path.join(folder, 'scripts'));
  fs.writeFileSync(path.join(folder, 'bin', 'gh'), fakeGh, { mode: 0o755 });
  fs.writeFileSync(path.join(folder, 'bin', 'curl'), fakeCurl, { mode: 0o755 });
  fs.copyFileSync(script, path.join(folder, 'scripts', 'check-argon2-upstream.sh'));
  fs.writeFileSync(
    path.join(folder, 'scripts', 'argon2.sh'),
    `ARGON2_REPOSITORY=P-H-C/phc-winner-argon2\nARGON2_COMMIT=${PINNED}\nARGON2_READ_ADVISORIES="GHSA-read-0000-0000 OSV-2020-1"\n`,
  );
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

function check(env: Record<string, string> = {}) {
  const result = spawnSync('bash', [path.join(folder, 'scripts', 'check-argon2-upstream.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${path.join(folder, 'bin')}:${process.env.PATH}`,
      FAKE_HEAD: PINNED,
      FAKE_ADVISORIES: '',
      FAKE_OSV: '{}',
      ...env,
    },
  });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

describe('the weekly check of the reference Argon2 code', () => {
  it('passes while the default branch is at the copied commit, with nothing listed', () => {
    expect(check()).toEqual({
      status: 0,
      output: `P-H-C/phc-winner-argon2: master is at the copied ${PINNED}, with no advisory or vulnerability listed.\n`,
      errors: '',
    });
  });

  it('fails when the default branch has moved', () => {
    const { status, errors } = check({ FAKE_HEAD: LATER });

    expect(status).toBe(1);
    expect(errors).toContain(`master is at ${LATER}, and flust copies ${PINNED}.`);
    expect(errors).toContain(`/compare/${PINNED}...${LATER}`);
  });

  it('fails on a security advisory of the repository not read yet', () => {
    const { status, errors } = check({
      FAKE_ADVISORIES: 'GHSA-read-0000-0000 GHSA-new1-0000-0000',
    });

    expect(status).toBe(1);
    expect(errors).toContain(
      'security advisories for P-H-C/phc-winner-argon2: GHSA-new1-0000-0000 (',
    );
    expect(errors).not.toContain('GHSA-read-0000-0000');
  });

  it('fails on a vulnerability that OSV lists for the commit, not read yet', () => {
    const { status, errors } = check({
      FAKE_OSV: JSON.stringify({ vulns: [{ id: 'OSV-2020-1' }, { id: 'OSV-2027-9' }] }),
    });

    expect(status).toBe(1);
    expect(errors).toContain(`OSV lists vulnerabilities for ${PINNED}: OSV-2027-9 (`);
  });

  it('passes when everything listed was read', () => {
    expect(
      check({
        FAKE_ADVISORIES: 'GHSA-read-0000-0000',
        FAKE_OSV: JSON.stringify({ vulns: [{ id: 'OSV-2020-1' }] }),
      }).status,
    ).toBe(0);
  });

  it('reports every reason at once', () => {
    const { status, errors } = check({
      FAKE_HEAD: LATER,
      FAKE_ADVISORIES: 'GHSA-new1-0000-0000',
      FAKE_OSV: JSON.stringify({ vulns: [{ id: 'OSV-2027-9' }] }),
    });

    expect(status).toBe(1);
    expect(errors.trim().split('\n')).toHaveLength(3);
  });

  it.each([
    ['a branch without a commit', { FAKE_HEAD: '' }],
    ['a failing advisory request', { FAKE_ADVISORIES_STATUS: '1' }],
    ['a failing OSV request', { FAKE_OSV_STATUS: '22' }],
    ['an OSV answer that is not JSON', { FAKE_OSV: '<html>' }],
    ['an OSV answer without a list', { FAKE_OSV: '{"vulns": 3}' }],
  ])('cannot check on %s', (_name, env) => {
    expect(check(env).status).toBe(2);
  });
});
