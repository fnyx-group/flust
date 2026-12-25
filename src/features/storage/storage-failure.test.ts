import { failureScreen, mayNeverPass } from '@/features/storage/storage-failure';

describe('failureScreen', () => {
  it.each(['key-missing', 'database-unreadable', 'journey-corrupted'] as const)(
    'offers a reset for %s',
    (failure) => {
      expect(failureScreen(failure)).toEqual({ kind: 'reset', reason: failure });
    },
  );

  it.each([
    'key-unavailable',
    'cipher-unavailable',
    'schema-too-new',
    'migration-failed',
    'storage-unavailable',
    'reset-failed',
    'storage-failed',
  ] as const)('never offers a reset for %s', (failure) => {
    expect(failureScreen(failure)).toEqual({ kind: 'retry', reason: failure });
  });
});

describe('mayNeverPass', () => {
  it.each(['key-unavailable', 'storage-unavailable'] as const)(
    'holds for %s, which nothing may ever settle',
    (failure) => expect(mayNeverPass(failure)).toBe(true),
  );

  it.each(['cipher-unavailable', 'schema-too-new', 'migration-failed', 'storage-failed'] as const)(
    'does not hold for %s, whose data is intact or waits for an update',
    (failure) => expect(mayNeverPass(failure)).toBe(false),
  );
});
