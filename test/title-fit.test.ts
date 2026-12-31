import { RANKS } from '@/domain/ranks';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';
import { fontOf, type Font } from './font-file';

import { maxFontScale, spacing, typography } from '@/ui/theme';
import { titleScale, wordsOf, wordWidth } from '@/ui/title-fit';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const roman = fontOf(typography.screenTitle.fontFamily);
const sheet = fontOf(typography.heading.fontFamily);

const TITLE_SPACING = typography.screenTitle.letterSpacing / typography.screenTitle.fontSize;

// The titles of each language, and the unlocked ranks.
const titles = supportedLanguages.flatMap((language) => {
  const { t, getResourceBundle } = createI18n(language);
  const texts = titlesOf(getResourceBundle(language, 'translation') as object);
  const plain = (
    [
      'tabs.settings',
      'tabs.journey',
      'journal.title',
      'statistics.title',
      'backup.title',
      'filter.title',
      'licenses.title',
      'ranks.collection.title',
      'restore.restoring',
      'erase.erasing',
      'erase.confirm.title',
      'restore.confirm.title',
      'export.confirm.title',
      'filter.disclosure.title',
      'filter.request.confirmFilterTitle',
      'filter.request.confirmYoutubeTitle',
      'journal.note.deleteConfirm.title',
      'journal.note.leave.title',
      'profile.plan.removeConfirm.title',
      'errors.report.confirm.title',
      'help.country',
    ] as const
  ).map((key) => t(key));
  const ranks = RANKS.map((rank) => t(`ranks.names.${rank.id}`));
  return [...texts, ...plain, ...ranks].map((text) =>
    text.replace('{{name}}', t('ranks.names.free-soul')).replace('{{year}}', 'XVIII'),
  );
});

// Every rank, and Ocean with the longest year of a seal.
const rankNames = supportedLanguages.flatMap((language) => {
  const { t } = createI18n(language);
  const ocean = t('ranks.names.free-soul');
  return [
    ...RANKS.map((rank) => t(`ranks.names.${rank.id}`)),
    t('ranks.seal.title', { name: ocean, year: 'XVIII' }),
  ];
});

// A title can have one text for each reason.
function titlesOf(value: object, path = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? titlesOf(child as object, `${path}${key}.`)
      : /(Title|\.title)(New|Edit|\.[a-z-]+)?$/.test(path + key)
        ? [String(child)]
        : [],
  );
}

function romanWidth(font: Font, text: string): number {
  return font.width(text) + text.length * TITLE_SPACING;
}

// The real width of each word, in shares of the size of the title.
function measured(title: string, font: Font): { word: string; width: number }[] {
  return wordsOf(title).map((word) => ({ word, width: romanWidth(font, word) }));
}

// The width of the line inside the padding of a screen 360 points wide.
const ROOM = 360 - 2 * spacing.screen;

function sizeAt(title: string, fontScale: number): number {
  const { fontSize } = typography.screenTitle;
  const cap = maxFontScale.title;
  return fontSize * titleScale({ title, fontSize, room: ROOM, fontScale, cap });
}

describe('the width of a word', () => {
  it('is never under what the fonts draw, in any title', () => {
    expect(titles.length).toBeGreaterThan(100);
    const short = titles.flatMap((title) =>
      [roman, sheet].flatMap((font) =>
        measured(title, font).filter(({ word, width }) => width > wordWidth(word)),
      ),
    );
    expect(short).toEqual([]);
  });

  // The name of the current rank, and of a new one, on the whole line.
  it.each(['currentRankName', 'unlockRankName'] as const)(
    'keeps the words of a rank whole as %s at 2.0',
    (type) => {
      const { fontSize, fontFamily } = typography[type];
      const cap = maxFontScale[type];
      for (const width of [320, 360]) {
        const room = width - 2 * spacing.screen;
        const broken = rankNames.filter((title) => {
          const size = fontSize * titleScale({ title, fontSize, room, fontScale: 2, cap });
          return measured(title, fontOf(fontFamily)).some((word) => word.width * size > room);
        });
        expect(broken).toEqual([]);
      }
    },
  );

  it('is close enough not to hold a title back for nothing', () => {
    for (const title of titles) {
      for (const { word, width } of measured(title, roman)) {
        if (word.length > 4) expect(wordWidth(word)).toBeLessThan(1.5 * width);
      }
    }
  });

  it('keeps the sign of French punctuation with the word before it', () => {
    expect(wordsOf('Pourquoi tu arrêtes\u202f?')).toEqual(['Pourquoi', 'tu', 'arrêtes\u202f?']);
    expect(wordsOf('Est-ce le bon jour')).toEqual(['Est-ce', 'le', 'bon', 'jour']);
  });
});

describe('titleScale', () => {
  const at = (title: string, width: number, fontScale: number) =>
    titleScale({ title, fontSize: 34, room: width - 40, fontScale, cap: maxFontScale.title });

  it('follows the text size up to the cap', () => {
    expect(at('Journal', 390, 0.85)).toBe(0.85);
    expect(at('Journal', 390, 1)).toBe(1);
    expect(at('Journal', 390, 1.2)).toBe(1.2);
    expect(at('Journal', 390, 2)).toBe(maxFontScale.title);
  });

  // Larger, the welcome title pushes the button under it out of a small screen at 2.0.
  it('lets no title get larger than the welcome title', () => {
    const caps = {
      screenTitle: maxFontScale.title,
      heading: maxFontScale.heading,
      currentRankName: maxFontScale.currentRankName,
      unlockRankName: maxFontScale.unlockRankName,
    };
    for (const type of ['screenTitle', 'heading', 'currentRankName', 'unlockRankName'] as const) {
      expect(typography[type].fontSize * caps[type]).toBeLessThanOrEqual(
        typography.welcomeTitle.fontSize * maxFontScale.welcomeTitle + 0.001,
      );
    }
  });

  it('stops where the longest word fills the line', () => {
    const scale = at('Verrouillage', 320, 2);
    expect(scale).toBeLessThan(maxFontScale.title);
    expect(34 * scale * wordWidth('Verrouillage')).toBeCloseTo(280);
  });

  it('shows every title at its own size on a 360 point screen', () => {
    expect(titles.filter((title) => sizeAt(title, 1) < typography.screenTitle.fontSize)).toEqual(
      [],
    );
  });

  it('keeps large text large on a 360 point screen', () => {
    for (const title of titles) expect(sizeAt(title, 2)).toBeGreaterThan(34);
  });
});
