import { MAX_BACKUP_BYTES } from '@/domain/backup';
import { err, ok } from '@/domain/result';
import { confirmOwner, makeBackup, type BackupDeps } from '@/features/backup/backup-flow';

const NAME = 'flust-2026-12-12.flustbackup';

function setUp(overrides: Partial<BackupDeps> = {}) {
  const steps: string[] = [];
  const saved: { name: string; bytes: number[] }[] = [];
  let plain: Uint8Array | null = null;
  const deps: BackupDeps = {
    async confirmOwner() {
      steps.push('confirm');
      return true;
    },
    async snapshot() {
      steps.push('snapshot');
      plain = new Uint8Array([1, 2, 3]);
      return ok(plain);
    },
    async seal(passphrase, content) {
      steps.push(`seal ${passphrase} ${[...content].join(',')}`);
      return new Uint8Array([9, 9]);
    },
    async saveAs(name, bytes) {
      steps.push('save');
      saved.push({ name, bytes: [...bytes] });
      return { saved: true, name: `${name.replace('.flustbackup', '')} (1).flustbackup` };
    },
    fileName: () => NAME,
    ...overrides,
  };
  return { deps, steps, saved, plain: () => plain };
}

describe('makeBackup', () => {
  it('confirms, reads, encrypts, then saves the encrypted file where the person chooses', async () => {
    const { deps, steps, saved } = setUp();

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({
      kind: 'saved',
      fileName: 'flust-2026-12-12 (1).flustbackup',
    });
    expect(steps).toEqual(['confirm', 'snapshot', 'seal un éléphant rose 1,2,3', 'save']);
    expect(saved).toEqual([{ name: NAME, bytes: [9, 9] }]);
  });

  it('says saved without a name when the provider shows none', async () => {
    const { deps } = setUp({ saveAs: async () => ({ saved: true, name: null }) });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'saved', fileName: null });
  });

  it('clears the clear content once it is encrypted', async () => {
    const { deps, plain } = setUp();

    await makeBackup(deps, 'un éléphant rose');

    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
  });

  it('clears the clear content and opens no dialog when the encryption fails', async () => {
    const { deps, plain, steps } = setUp({
      seal: () => Promise.reject(new Error('derivation-failed')),
    });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'encryption-failed' });
    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
    expect(steps).not.toContain('save');
  });

  it('reads nothing when the phone does not confirm', async () => {
    const { deps, steps } = setUp({ confirmOwner: async () => false });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'not-confirmed' });
    expect(steps).toEqual([]);
  });

  it('fails without encrypting or opening the dialog when the data cannot be read', async () => {
    const { deps, steps } = setUp({ snapshot: async () => err('storage-failed') });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'failed' });
    expect(steps).toEqual(['confirm']);
  });

  it('reports a closed dialog as cancelled', async () => {
    const { deps } = setUp({ saveAs: async () => ({ saved: false }) });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'cancelled' });
  });

  // It used to read like a closed dialog: the screen came back without a word.
  it('says that flust locked before the dialog could open', async () => {
    const { deps } = setUp({ saveAs: async () => 'locked' });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'locked' });
  });

  it('fails when the file cannot be written or does not read back the same', async () => {
    const { deps } = setUp({ saveAs: () => Promise.reject(new Error('read-back differs')) });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'failed' });
  });

  // One was saved, then refused by the restore.
  it.each([
    ['content', MAX_BACKUP_BYTES + 1, 0, ['confirm', 'snapshot']],
    ['file', 3, MAX_BACKUP_BYTES + 1, ['confirm', 'snapshot', 'seal']],
  ])('opens no dialog for a %s too large to restore', async (_, plain, file, expected) => {
    const steps: string[] = [];
    const content = new Uint8Array(plain).fill(1);
    const { deps } = setUp({
      confirmOwner: async () => steps.push('confirm') > 0,
      snapshot: async () => {
        steps.push('snapshot');
        return ok(content);
      },
      seal: async () => {
        steps.push('seal');
        return new Uint8Array(file);
      },
      saveAs: async () => {
        steps.push('save');
        return { saved: true, name: null };
      },
    });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'too-large' });
    expect(steps).toEqual(expected);
    expect(content.every((byte) => byte === 0)).toBe(true);
  });

  it('saves the largest file that a restore opens', async () => {
    const { deps } = setUp({ seal: async () => new Uint8Array(MAX_BACKUP_BYTES) });

    expect(await makeBackup(deps, 'un éléphant rose')).toMatchObject({ kind: 'saved' });
  });

  it('says when the write failed over an older file', async () => {
    const lost = Object.assign(new Error('lost'), { code: 'older-file-lost' });
    const { deps } = setUp({ saveAs: () => Promise.reject(lost) });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'older-file-lost' });
  });

  it('says when the saved file could not be checked, on iOS', async () => {
    const { deps } = setUp({
      saveAs: () =>
        Promise.reject(Object.assign(new Error('unchecked'), { code: 'left-unchecked' })),
    });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'left-unchecked' });
  });
});

describe('confirmOwner', () => {
  it('asks nothing when the app lock is off', async () => {
    const asked: string[] = [];

    const confirmed = await confirmOwner({
      lockEnabled: false,
      security: async () => {
        asked.push('security');
        return { kind: 'passcode' };
      },
      authenticate: async () => {
        asked.push('authenticate');
        return 'failed';
      },
    });

    expect(confirmed).toBe(true);
    expect(asked).toEqual([]);
  });

  it('asks the phone when the app lock is on', async () => {
    const deps = (outcome: 'success' | 'cancelled') => ({
      lockEnabled: true,
      security: async () => ({ kind: 'passcode' as const }),
      authenticate: async () => outcome,
    });

    expect(await confirmOwner(deps('success'))).toBe(true);
    expect(await confirmOwner(deps('cancelled'))).toBe(false);
  });

  it('lets a lock that cannot ask go, on a phone with no screen lock', async () => {
    const confirmed = await confirmOwner({
      lockEnabled: true,
      security: async () => ({ kind: 'none' }),
      authenticate: async () => 'failed',
    });

    expect(confirmed).toBe(true);
  });
});
