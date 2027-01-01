import { parseNoteContent, toNoteId, type NoteSummary } from '@/domain/journal';
import { MS_PER_DAY } from '@/domain/time';
import { unwrap } from '@test/arbitraries';
import {
  noteDateTime,
  noteGroupTitle,
  noteListDate,
  noteListDay,
  noteListExcerpt,
  noteRowLabel,
  PROMPT_IDS,
} from '@/features/journal/labels';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en').t;
const french = createI18n('fr').t;

const wednesday = Date.UTC(2025, 10, 12) / MS_PER_DAY;

describe('noteListDate', () => {
  it('writes the stored local day with a capital letter', () => {
    expect(noteListDate('fr', wednesday)).toBe('Mercredi 12 nov.');
    expect(noteListDate('en', wednesday)).toBe('Wednesday, Nov 12');
  });
});

describe('noteListDay', () => {
  it('gives the parts of the same date, as each language writes them', () => {
    expect(noteListDay('fr', wednesday)).toEqual({ day: '12', month: 'nov.' });
    expect(noteListDay('en', wednesday)).toEqual({ day: '12', month: 'Nov' });
  });
});

describe('noteGroupTitle', () => {
  it('names the two recent weeks', () => {
    expect(noteGroupTitle(french, 'fr', { kind: 'this-week' }, 2026)).toBe('Cette semaine');
    expect(noteGroupTitle(french, 'fr', { kind: 'last-week' }, 2026)).toBe('Semaine dernière');
    expect(noteGroupTitle(english, 'en', { kind: 'last-week' }, 2026)).toBe('Last week');
  });

  it('shows the year of a month only when it is not the current one', () => {
    const october = { kind: 'month', year: 2026, month: 10 } as const;
    expect(noteGroupTitle(french, 'fr', october, 2026)).toBe('Octobre');
    expect(noteGroupTitle(french, 'fr', october, 2027)).toBe('Octobre 2026');
    expect(noteGroupTitle(english, 'en', october, 2027)).toBe('October 2026');
  });
});

describe('noteDateTime', () => {
  const local = { year: 2026, month: 11, day: 13, hour: 22, minute: 14 };

  it('writes the date and the time, in 24 or 12 hours', () => {
    expect(noteDateTime(french, 'fr', local, 2026, false)).toBe(
      'Vendredi 13 novembre, 22\u00a0h\u00a014',
    );
    expect(noteDateTime(english, 'en', local, 2026, true)).toMatch(
      /^Friday, November 13, 10:14\sPM$/,
    );
    expect(noteDateTime(english, 'en', local, 2026, false)).toBe('Friday, November 13, 22:14');
  });

  it('adds the year of another year', () => {
    expect(noteDateTime(french, 'fr', local, 2027, false)).toBe(
      'Vendredi 13 novembre 2026, 22\u00a0h\u00a014',
    );
  });
});

describe('noteRowLabel', () => {
  const id = toNoteId(1);
  if (id === null) throw new Error('invalid id');
  const note: NoteSummary = { id, day: wednesday, createdAt: 0, title: null, excerpt: 'Calm day.' };

  it('reads the date, the title if any, then the text', () => {
    expect(noteRowLabel('fr', note)).toBe('Mercredi 12 nov., Calm day.');
    const { title } = unwrap(parseNoteContent({ title: 'Un bon jour', body: 'Text' }));
    expect(noteRowLabel('fr', { ...note, title })).toBe('Mercredi 12 nov., Un bon jour, Calm day.');
  });

  it('reads the text on one line and stops after a word near 100 characters', () => {
    const excerpt = `First line.\n\n${'word '.repeat(60).trim()}`;
    const label = noteRowLabel('en', { ...note, excerpt });
    expect(label.startsWith('Wednesday, Nov 12, First line. word word')).toBe(true);
    expect(label.endsWith('word...')).toBe(true);
    expect(label.length).toBeLessThanOrEqual('Wednesday, Nov 12, '.length + 103);
  });

  it.each([
    ['leaves out an emoji the cut would split', 99, ''],
    ['keeps an emoji that ends at the cut', 98, '\u{1f30a}'],
  ])('%s', (_, before, kept) => {
    const excerpt = `${'a'.repeat(before)}\u{1f30a}${'b'.repeat(120)}`;
    expect(noteRowLabel('en', { ...note, excerpt })).toBe(
      `Wednesday, Nov 12, ${'a'.repeat(before)}${kept}...`,
    );
  });
});

describe('noteListExcerpt', () => {
  it('shrinks blank lines to one line break', () => {
    expect(noteListExcerpt('One\n\n\nTwo\n \nThree\nFour')).toBe('One\nTwo\nThree\nFour');
  });
});

describe('prompts', () => {
  it('have a label and a starter in each language', () => {
    for (const { t } of supportedLanguages.map((language) => createI18n(language))) {
      for (const id of PROMPT_IDS) {
        expect(t(`journal.note.promptLabels.${id}`)).not.toMatch(/^journal\./);
        expect(t(`journal.note.promptStarters.${id}`)).toMatch(/ $/);
      }
    }
  });

  // docs/design/design-system.md: French text never assumes the user's gender.
  it('use the neutral French wording', () => {
    expect(french('journal.note.promptLabels.helped')).toBe("Qu'est-ce qui t'a fait du bien ?");
    expect(french('journal.note.promptStarters.helped')).toBe("Ce qui m'a fait du bien, c'est ");
  });
});
