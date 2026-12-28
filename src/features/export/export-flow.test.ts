import type { BackupSnapshot } from '@/data/backup-repository';
import { err, ok } from '@/domain/result';
import { makeExport, type ExportFlowDeps } from '@/features/export/export-flow';
import { createI18n } from '@/lib/i18n';
import { fixedOffset } from '@test/zones';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const NAME = 'flust-export-2026-12-13.json';

const SNAPSHOT: BackupSnapshot = {
  format: 1,
  schemaVersion: 7,
  createdAt: Date.UTC(2026, 11, 13, 9, 30),
  tables: { journey: [{ id: 1, start_at: Date.UTC(2026, 10, 1) }] },
  settings: {},
};

function setUp(overrides: Partial<ExportFlowDeps> = {}) {
  const steps: string[] = [];
  const saved: { name: string; text: string; file: Uint8Array }[] = [];
  const deps: ExportFlowDeps = {
    async confirmOwner() {
      steps.push('confirm');
      return true;
    },
    async read() {
      steps.push('read');
      return ok(SNAPSHOT);
    },
    document: { t: createI18n('en').t, language: 'en', offsetAt: fixedOffset(60) },
    async saveAs(name, file) {
      steps.push('save');
      saved.push({ name, text: new TextDecoder().decode(file), file });
      return { saved: true, name: 'flust-export-2026-12-13 (1).json' };
    },
    fileName: () => NAME,
    ...overrides,
  };
  return { deps, steps, saved };
}

describe('makeExport', () => {
  it('confirms, reads, then saves the readable file where the person chooses', async () => {
    const { deps, steps, saved } = setUp();

    expect(await makeExport(deps)).toEqual({
      kind: 'saved',
      fileName: 'flust-export-2026-12-13 (1).json',
    });
    expect(steps).toEqual(['confirm', 'read', 'save']);
    expect(saved.map(({ name }) => name)).toEqual([NAME]);
    expect(JSON.parse(saved[0]?.text ?? '')).toMatchObject({
      app: 'flust',
      journey: { startedAt: '2026-11-01T01:00:00+01:00' },
    });
  });

  it('clears the bytes of the file once written', async () => {
    const { deps, saved } = setUp();

    await makeExport(deps);

    expect(saved[0]?.file.every((byte) => byte === 0)).toBe(true);
  });

  it('says saved without a name when the provider shows none', async () => {
    const { deps } = setUp({ saveAs: async () => ({ saved: true, name: null }) });

    expect(await makeExport(deps)).toEqual({ kind: 'saved', fileName: null });
  });

  it('reads nothing when the phone check does not pass', async () => {
    const { deps, steps } = setUp({ confirmOwner: async () => false });

    expect(await makeExport(deps)).toEqual({ kind: 'not-confirmed' });
    expect(steps).toEqual([]);
  });

  it('opens no dialog when the data cannot be read', async () => {
    const { deps, steps } = setUp({ read: async () => err('storage-failed') });

    expect(await makeExport(deps)).toEqual({ kind: 'read-failed' });
    expect(steps).toEqual(['confirm']);
  });

  it('opens no dialog when the document cannot be made', async () => {
    const { deps, steps } = setUp({
      document: {
        t: createI18n('en').t,
        language: 'en',
        offsetAt: () => {
          throw new Error('no zone');
        },
      },
    });

    expect(await makeExport(deps)).toEqual({ kind: 'read-failed' });
    expect(steps).toEqual(['confirm', 'read']);
  });

  it('says cancelled when the person closes the dialog', async () => {
    const { deps } = setUp({ saveAs: async () => ({ saved: false }) });

    expect(await makeExport(deps)).toEqual({ kind: 'cancelled' });
  });

  it('says failed when the file could not be written', async () => {
    const { deps } = setUp({ saveAs: () => Promise.reject(new Error('read-back differs')) });

    expect(await makeExport(deps)).toEqual({ kind: 'failed' });
  });

  it('says the file may be left when it could not be checked or deleted', async () => {
    const { deps } = setUp({
      saveAs: () =>
        Promise.reject(Object.assign(new Error('unchecked'), { code: 'left-unchecked' })),
    });

    expect(await makeExport(deps)).toEqual({ kind: 'left-unchecked' });
  });

  it('says that flust locked before the dialog could open, and clears the file', async () => {
    let bytes: Uint8Array | null = null;
    const { deps } = setUp({
      saveAs: async (_, file) => {
        bytes = file;
        return 'locked';
      },
    });

    expect(await makeExport(deps)).toEqual({ kind: 'locked' });
    expect(new Set(bytes ?? [])).toEqual(new Set([0]));
  });

  it('says when the write failed over an older file', async () => {
    const lost = Object.assign(new Error('lost'), { code: 'older-file-lost' });
    const { deps } = setUp({ saveAs: () => Promise.reject(lost) });

    expect(await makeExport(deps)).toEqual({ kind: 'older-file-lost' });
  });
});
