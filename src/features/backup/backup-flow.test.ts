import type { BackupFolder } from '@/data/native/backup-folder';
import { err, ok } from '@/domain/result';
import { confirmOwner, makeBackup, type BackupDeps } from '@/features/backup/backup-flow';

const NAME = 'flust-2026-12-12.flustbackup';

function setUp(overrides: Partial<BackupDeps> = {}, folderFails = false) {
  const steps: string[] = [];
  const saved: { name: string; bytes: number[] }[] = [];
  let plain: Uint8Array | null = null;
  const folder: BackupFolder = {
    async save(name, bytes) {
      steps.push('save');
      if (folderFails) throw new Error('No space left');
      saved.push({ name, bytes: [...bytes] });
      return `${name} (1)`;
    },
  };
  const deps: BackupDeps = {
    async confirmOwner() {
      steps.push('confirm');
      return true;
    },
    async pickFolder() {
      steps.push('pick');
      return folder;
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
    fileName: () => NAME,
    ...overrides,
  };
  return { deps, steps, saved, plain: () => plain };
}

describe('makeBackup', () => {
  it('confirms, picks the folder, reads, encrypts, then writes the encrypted file', async () => {
    const { deps, steps, saved } = setUp();

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({
      kind: 'saved',
      fileName: `${NAME} (1)`,
    });
    expect(steps).toEqual(['confirm', 'pick', 'snapshot', 'seal un éléphant rose 1,2,3', 'save']);
    expect(saved).toEqual([{ name: NAME, bytes: [9, 9] }]);
  });

  it('clears the clear content once it is encrypted', async () => {
    const { deps, plain } = setUp();

    await makeBackup(deps, 'un éléphant rose');

    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
  });

  it('clears the clear content when the encryption fails', async () => {
    const { deps, plain, steps } = setUp({
      seal: () => Promise.reject(new Error('derivation-failed')),
    });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'encryption-failed' });
    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
    expect(steps).not.toContain('save');
  });

  it('stops before the folder when the phone does not confirm', async () => {
    const { deps, steps } = setUp({ confirmOwner: async () => false });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'not-confirmed' });
    expect(steps).toEqual([]);
  });

  it('reads nothing when the person closes the folder picker', async () => {
    const { deps, steps } = setUp({
      pickFolder: async () => {
        steps.push('pick');
        return null;
      },
    });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'cancelled' });
    expect(steps).toEqual(['confirm', 'pick']);
  });

  it('fails when the folder picker fails', async () => {
    const { deps, steps } = setUp({ pickFolder: () => Promise.reject(new Error('No activity')) });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'failed' });
    expect(steps).toEqual(['confirm']);
  });

  it('fails without encrypting when the data cannot be read', async () => {
    const { deps, steps } = setUp({ snapshot: async () => err('storage-failed') });

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'failed' });
    expect(steps).toEqual(['confirm', 'pick']);
  });

  it('fails when the file cannot be written', async () => {
    const { deps, steps } = setUp({}, true);

    expect(await makeBackup(deps, 'un éléphant rose')).toEqual({ kind: 'failed' });
    expect(steps.at(-1)).toBe('save');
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
