import { err, ok } from '@/domain/result';
import {
  checkFile,
  pickBackupFile,
  restoreFromFile,
  type CheckDeps,
  type RestoreDeps,
} from '@/features/restore/restore-flow';

function coded(code: string): Error {
  return Object.assign(new Error(code), { code });
}

describe('pickBackupFile', () => {
  it('opens the dialog once the phone confirms', async () => {
    const file = new Uint8Array([1, 2]);

    expect(
      await pickBackupFile({ confirmOwner: async () => true, pick: async () => file }),
    ).toEqual({ kind: 'picked', file });
  });

  it('opens no dialog when the phone does not confirm', async () => {
    const pick = jest.fn(async () => new Uint8Array());

    expect(await pickBackupFile({ confirmOwner: async () => false, pick })).toEqual({
      kind: 'not-confirmed',
    });
    expect(pick).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<Uint8Array | null | 'locked'>, string]>([
    ['a closed dialog', async () => null, 'cancelled'],
    ['a dialog that the lock kept closed', async () => 'locked', 'locked'],
    ['a file larger than any backup', () => Promise.reject(coded('too-large')), 'not-a-backup'],
    ['a file that cannot be read', () => Promise.reject(coded('unreadable')), 'failed'],
    ['a phone short of memory', () => Promise.reject(coded('out-of-memory')), 'out-of-memory'],
  ])('reports %s', async (_, pick, kind) => {
    expect(await pickBackupFile({ confirmOwner: async () => true, pick })).toEqual({ kind });
  });
});

describe('restoreFromFile', () => {
  const file = new Uint8Array([9, 9]);

  function setUp(overrides: Partial<RestoreDeps> = {}) {
    let plain: Uint8Array | null = null;
    const restored: number[][] = [];
    const deps: RestoreDeps = {
      async open(passphrase, bytes) {
        expect(passphrase).toBe('un éléphant rose');
        expect(bytes).toBe(file);
        plain = new Uint8Array([1, 2, 3]);
        return plain;
      },
      async restore(content) {
        restored.push([...content]);
        return ok(undefined);
      },
      ...overrides,
    };
    return { deps, restored, plain: () => plain };
  }

  it('restores the decrypted content, then clears it', async () => {
    const { deps, restored, plain } = setUp();

    expect(await restoreFromFile(deps, 'un éléphant rose', file)).toEqual({ kind: 'restored' });
    expect(restored).toEqual([[1, 2, 3]]);
    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
  });

  it.each([
    ['wrong-passphrase-or-damaged', 'wrong-passphrase'],
    ['unknown-version', 'too-new'],
    ['not-a-backup', 'not-a-backup'],
    ['derivation-failed', 'decryption-failed'],
    ['out-of-memory', 'out-of-memory'],
    ['something else', 'failed'],
  ])('reports a file refused with %s, and restores nothing', async (code, kind) => {
    const { deps, restored } = setUp({ open: () => Promise.reject(coded(code)) });

    expect(await restoreFromFile(deps, 'un éléphant rose', file)).toEqual({ kind });
    expect(restored).toEqual([]);
  });

  it.each([
    ['not-a-backup', 'not-a-backup'],
    ['too-new', 'too-new'],
    ['refused', 'refused'],
    ['storage-failed', 'failed'],
  ] as const)('reports content refused with %s, and clears it', async (error, kind) => {
    const { deps, plain } = setUp({ restore: async () => err(error) });

    expect(await restoreFromFile(deps, 'un éléphant rose', file)).toEqual({ kind });
    expect([...(plain() ?? [])]).toEqual([0, 0, 0]);
  });

  it('fails when the restore throws', async () => {
    const { deps } = setUp({ restore: () => Promise.reject(new Error('gone')) });

    expect(await restoreFromFile(deps, 'un éléphant rose', file)).toEqual({ kind: 'failed' });
  });
});

describe('checkFile', () => {
  const file = new Uint8Array([9, 9]);

  function setUp(overrides: Partial<CheckDeps> = {}) {
    const plain = new Uint8Array([1, 2, 3]);
    const checked: number[][] = [];
    const deps: CheckDeps = {
      open: async () => plain,
      async check(content) {
        checked.push([...content]);
        return ok({ createdAt: 5 });
      },
      ...overrides,
    };
    return { deps, checked, plain };
  }

  it('says when the backup was made, and clears the decrypted content', async () => {
    const { deps, checked, plain } = setUp();

    expect(await checkFile(deps, 'un éléphant rose', file)).toEqual({
      kind: 'checked',
      createdAt: 5,
    });
    expect(checked).toEqual([[1, 2, 3]]);
    expect([...plain]).toEqual([0, 0, 0]);
  });

  it('checks nothing of a file that does not open', async () => {
    const { deps, checked } = setUp({
      open: () => Promise.reject(coded('wrong-passphrase-or-damaged')),
    });

    expect(await checkFile(deps, 'un éléphant rose', file)).toEqual({ kind: 'wrong-passphrase' });
    expect(checked).toEqual([]);
  });

  it.each<[string, CheckDeps['check'], string]>([
    ['is refused', async () => err('refused'), 'refused'],
    ['cannot be checked by the phone', async () => err('storage-failed'), 'failed'],
    ['makes the check throw', () => Promise.reject(new Error('gone')), 'failed'],
  ])('reports content that %s, and clears it', async (_, check, kind) => {
    const { deps, plain } = setUp({ check });

    expect(await checkFile(deps, 'un éléphant rose', file)).toEqual({ kind });
    expect([...plain]).toEqual([0, 0, 0]);
  });
});
