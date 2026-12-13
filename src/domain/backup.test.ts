import {
  backupFileName,
  checkPassphrase,
  exportFileName,
  MIN_PASSPHRASE_LENGTH,
  passphraseLength,
} from '@/domain/backup';

describe('backup passphrase', () => {
  it('needs at least 12 characters', () => {
    expect(MIN_PASSPHRASE_LENGTH).toBe(12);
    expect(checkPassphrase('a'.repeat(11), 'a'.repeat(11))).toBe('too-short');
    expect(checkPassphrase('a'.repeat(12), 'a'.repeat(12))).toBe('ok');
  });

  it('counts an accent typed as two code points once', () => {
    const decomposed = 'é'.repeat(12);

    expect(decomposed).toHaveLength(24);
    expect(passphraseLength(decomposed)).toBe(12);
    expect(passphraseLength('é'.repeat(11) + 'é')).toBe(12);
  });

  it('counts a character outside the basic plane once', () => {
    expect(passphraseLength('\u{1F332}'.repeat(12))).toBe(12);
    expect(checkPassphrase('\u{1F332}'.repeat(11), '\u{1F332}'.repeat(11))).toBe('too-short');
  });

  it('needs the confirmation to match', () => {
    expect(checkPassphrase('un éléphant rose', 'un éléphant ros')).toBe('different');
    expect(checkPassphrase('un éléphant rose', 'Un éléphant rose')).toBe('different');
  });

  it('matches a confirmation typed in another Unicode form', () => {
    const composed = 'un éléphant rose';
    const decomposed = composed.normalize('NFD');

    expect(decomposed).not.toBe(composed);
    expect(checkPassphrase(composed, decomposed)).toBe('ok');
  });

  it('checks the length before the confirmation', () => {
    expect(checkPassphrase('court', 'autre')).toBe('too-short');
  });
});

describe('backup file name', () => {
  it('names the file after the local date', () => {
    expect(backupFileName(new Date(2026, 11, 12, 23, 59))).toBe('flust-2026-12-12.flustbackup');
    expect(backupFileName(new Date(2027, 0, 3, 0, 0))).toBe('flust-2027-01-03.flustbackup');
  });

  it('names the export after the local day too', () => {
    expect(exportFileName(new Date(2026, 11, 12, 23, 59))).toBe('flust-export-2026-12-12.json');
    expect(exportFileName(new Date(2027, 0, 3, 0, 0))).toBe('flust-export-2027-01-03.json');
  });
});
