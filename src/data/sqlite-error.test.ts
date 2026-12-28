import { checkVerdict, failsItsSeal, mayPass, saysDamaged } from '@/data/sqlite-error';

const failure = (code: number) =>
  new Error(`Call to function has been rejected. Caused by: Error code ${code}: some words`);

describe('the errors of SQLite', () => {
  it('takes only a damaged file and a wrong key for damage, with their extended codes', () => {
    const damaged = Array.from({ length: 1000 }, (_, code) => code).filter((code) =>
      saysDamaged(failure(code)),
    );
    expect(new Set(damaged.map((code) => code % 256))).toEqual(new Set([11, 26]));
    expect(damaged).toEqual(expect.arrayContaining([11, 26, 267]));
  });

  it('knows the errors that may pass', () => {
    expect([5, 6, 7, 10, 13, 14, 266].every((code) => mayPass(failure(code)))).toBe(true);
    expect([1, 11, 19, 20, 26].some((code) => mayPass(failure(code)))).toBe(false);
  });

  // What expo-sqlite gives of an error of execAsync.
  it('knows them by their words when there is no code', () => {
    const told = (words: string) =>
      mayPass(new Error(`Calling the 'execAsync' function has failed\nCaused by: ${words}\n`));
    expect(told('database or disk is full')).toBe(true);
    expect(told('disk I/O error')).toBe(true);
    expect(told('no such column: interrupted_at')).toBe(false);
    expect(told('CHECK constraint failed: out of memory or not')).toBe(false);
    expect(mayPass(new Error('Error code 19: disk I/O error'))).toBe(false);
  });

  it.each([undefined, null, 'Error code 11', new Error('malformed'), { message: 11 }])(
    'draws nothing from an error without a code (%p)',
    (error) => {
      expect(saysDamaged(error)).toBe(false);
      expect(mayPass(error)).toBe(false);
    },
  );
});

describe('checkVerdict', () => {
  it.each([
    ['ok', 'sound'],
    ['*** in database main ***\nTree 2 page 2: btreeInitPage() returns error code 11', 'damaged'],
    ['*** in database main ***\nFreelist: size is 0 but should be 3', 'damaged'],
    ['row 3 missing from index name', 'damaged'],
    ['*** in database main ***\nPage 9: unable to get the page. error code=11', 'damaged'],
    ['*** in database main ***\nPage 9: unable to get the page. error code=266', 'unknown'],
    ['*** in database main ***\nPage 9: unable to get the page. error code=7', 'unknown'],
    // Given by SQLCipher itself, for a damaged page and for a read or a memory error over an intact
    // file alike.
    ['*** in database main ***\nFreelist: failed to get page 18', 'unknown'],
    ['*** in database main ***\nTree 2 page 63 cell 0: failed to get page 60', 'unknown'],
    ['*** in database main ***\nTree 2 page 17: unable to get the page. error code=1', 'unknown'],
    [undefined, 'unknown'],
  ])('reads %p as %s', (row, verdict) => {
    expect(checkVerdict(row)).toBe(verdict);
  });
});

it.each([
  [['HMAC verification failed for page 60'], true],
  [['HMAC verification failed for page 60', 'HMAC verification failed for page 61'], true],
  // SQLCipher answers nothing for a sound file.
  [[], false],
  [['error reading 4096 bytes from file page 60 at offset 241664'], false],
  [['HMAC verification failed for page 9', 'error reading 4096 bytes from file page 60'], false],
  [['HMAC operation failed for page 60'], false],
  [['unable to allocate memory for hmac'], false],
])('takes only pages that were read for a broken seal: %p', (said, broken) => {
  expect(failsItsSeal(said.map((row) => ({ cipher_integrity_check: row })))).toBe(broken);
});
