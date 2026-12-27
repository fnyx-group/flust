import { RANKS } from '@/domain/ranks';
import { createI18n } from '@/lib/i18n';
import { fontOf, type Font } from './font-file';

import { accentedText } from '@/ui/accent';
import { accentRoom, accentType, maxFontScale, spacing, titleBleed, typography } from '@/ui/theme';
import { accentWidth, keepsAccentWhole, titleScale, wordsOf, wordWidth } from '@/ui/title-fit';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const roman = fontOf(typography.screenTitle.fontFamily);
const sheet = fontOf(typography.heading.fontFamily);
const italic = fontOf(accentType.fontFamily);

const TITLE_SPACING = typography.screenTitle.letterSpacing / typography.screenTitle.fontSize;
const LINE = typography.screenTitle.lineHeight / typography.screenTitle.fontSize;

// The titles of both languages: the marked ones, those of a single style, and the unlocked ranks.
const titles = (['fr', 'en'] as const).flatMap((language) => {
  const { t, getResourceBundle } = createI18n(language);
  const texts = valuesOf(getResourceBundle(language, 'translation') as object);
  const plain = (
    [
      'tabs.settings',
      'tabs.journey',
      'journal.title',
      'statistics.title',
      'backup.title',
      'reminders.title',
      'filter.title',
      'licenses.title',
      'lock.settings.title',
      'about.title',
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
  return [...texts.filter((text) => text.includes('<')), ...plain, ...ranks].map((text) =>
    text.replace('{{name}}', t('ranks.names.free-soul')).replace('{{year}}', 'XVIII'),
  );
});

// Every rank, and Ocean with the longest year of a seal.
const rankNames = (['fr', 'en'] as const).flatMap((language) => {
  const { t } = createI18n(language);
  const ocean = t('ranks.names.free-soul');
  return [
    ...RANKS.map((rank) => t(`ranks.names.${rank.id}`)),
    t('ranks.seal.title', { name: ocean, year: 'XVIII' }),
  ];
});

it('counts the widest letters of the italic at their real width or more', () => {
  for (const letter of ['\u0152', '\u00c6', 'W', 'M']) {
    expect(accentWidth(letter)).toBeGreaterThanOrEqual(italic.width(letter) + accentType.tracking);
  }
});

function valuesOf(value: object): string[] {
  return Object.values(value).flatMap((child) =>
    typeof child === 'object' && child !== null ? valuesOf(child as object) : [String(child)],
  );
}

// The narrow space is drawn by the italic as a no-break space (src/ui/title.tsx).
function italicWidth(text: string): number {
  const drawn = text.replaceAll('\u202f', '\u00a0');
  return (italic.width(drawn) + drawn.length * accentType.tracking) * accentType.scale;
}

function romanWidth(font: Font, text: string): number {
  return font.width(text) + text.length * TITLE_SPACING;
}

// The real width of each word, in shares of the size of the title.
function measured(title: string, font: Font): { word: string; width: number; accent: boolean }[] {
  const { before, accent } = accentedText(title);
  let at = 0;
  return wordsOf(title).map((word) => {
    const inAccent = at >= before.length && at < before.length + accent.length;
    at += word.length + 1;
    return {
      word,
      accent: inAccent,
      width: inAccent ? italicWidth(word) : romanWidth(font, word),
    };
  });
}

// The width of the line inside the padding of a screen 360 points wide.
const ROOM = 360 - 2 * spacing.screen;

function sizeAt(title: string, fontScale: number): number {
  const { fontSize } = typography.screenTitle;
  const cap = maxFontScale.title;
  return fontSize * titleScale({ title, fontSize, room: ROOM, fontScale, cap });
}

type Drawn = { character: string; accent: boolean; x: number };

// The lines of a screen title, as its real widths break them, with the spaces that Title joins.
function linesOf(title: string, screenWidth: number, fontScale: number) {
  const { fontSize } = typography.screenTitle;
  const room = screenWidth - 2 * spacing.screen;
  const size = fontSize * titleScale({ title, fontSize, room, fontScale, cap: maxFontScale.title });
  const { before, accent, after } = accentedText(title);
  const whole = keepsAccentWhole(accent, size, room);
  const drawn = [
    ...[...before].map((character) => ({ character, accent: false })),
    ...[...accent.replace(whole ? /[ \u202f]/g : /\u202f/g, '\u00a0')].map((character) => ({
      character,
      accent: true,
    })),
    ...[...after].map((character) => ({ character, accent: false })),
  ];
  const widthOf = ({ character, accent: italics }: (typeof drawn)[0]) =>
    (italics ? italicWidth(character) : romanWidth(roman, character)) * size;

  const words = drawn.reduce<(typeof drawn)[]>(
    (all, one) => {
      all[all.length - 1]?.push(one);
      if (one.character === ' ') all.push([]);
      return all;
    },
    [[]],
  );
  const lines: Drawn[][] = [[]];
  let x = 0;
  for (const word of words) {
    const width = word
      .filter(({ character }) => character !== ' ')
      .reduce((sum, one) => sum + widthOf(one), 0);
    if (x > 0 && x + width > room) {
      lines.push([]);
      x = 0;
    }
    for (const one of word) {
      lines[lines.length - 1]?.push({ ...one, x });
      x += widthOf(one);
    }
  }
  const texts = lines.map((line) =>
    line
      .map(({ character }) => character)
      .join('')
      .replaceAll('\u00a0', ' ')
      .trim(),
  );
  return { size, room, lines, texts, whole };
}

const SCREENS = [
  [390, 1],
  [360, 1],
  [390, 2],
  [360, 2],
] as const;

describe('the lines of a title', () => {
  it.each([
    ['Laisse passer <i>la vague.</i>', 390, 1, ['Laisse passer', 'la vague.']],
    ['Laisse passer <i>la vague.</i>', 360, 2, ['Laisse passer', 'la vague.']],
    ['Quand est-ce <i>le plus dur\u202f?</i>', 360, 1, ['Quand est-ce', 'le plus dur ?']],
    ['Quand est-ce <i>le plus dur\u202f?</i>', 360, 2, ['Quand est-ce', 'le plus dur ?']],
    ['Quand est-ce <i>le plus dur\u202f?</i>', 320, 2, ['Quand', 'est-ce', 'le plus dur ?']],
    [
      'Un filtre pour <i>tout le t\u00e9l\u00e9phone</i>',
      360,
      1,
      ['Un filtre pour', 'tout le t\u00e9l\u00e9phone'],
    ],
  ])('break %s before its italic part, on %d points at a text scale of %d', (...args) => {
    const [title, width, fontScale, expected] = args;
    expect(linesOf(title, width, fontScale).texts).toEqual(expected);
  });

  it('let an italic part wider than the line wrap', () => {
    const title = "Cet \u00e9cran <i>n'a pas pu s'afficher</i>";
    expect(linesOf(title, 390, 1).texts).toEqual(['Cet \u00e9cran', "n'a pas pu s'afficher"]);
    expect(linesOf(title, 360, 1).texts).toEqual(["Cet \u00e9cran n'a pas", "pu s'afficher"]);
    expect(linesOf(title, 360, 2).texts).toEqual(["Cet \u00e9cran n'a", 'pas pu', "s'afficher"]);
  });

  it.each(SCREENS)('stay on the line, on %d points at a text scale of %d', (width, fontScale) => {
    for (const title of titles) {
      const { size, room, whole } = linesOf(title, width, fontScale);
      const { accent } = accentedText(title);
      // A whole part always fits, and one that fits with 5 % to spare is always whole.
      if (whole) expect(italicWidth(accent) * size).toBeLessThanOrEqual(room);
      else expect(italicWidth(accent) * size).toBeGreaterThan(0.95 * room);
    }
  });

  // iOS keeps the descent of the tallest font of a line under its baseline, so a line without
  // italic sits closer to an italic one under it. Android spaces them evenly.
  it.each(SCREENS)('never touch, on %d points at a text scale of %d', (width, fontScale) => {
    const share = (accent: boolean) => (accent ? accentType.scale : 1);
    const touching = titles.filter((title) => {
      const { size, lines } = linesOf(title, width, fontScale);
      const descent = (line: Drawn[]) =>
        Math.max(...line.map(({ accent }) => (accent ? italic : roman).descent * share(accent)));
      const extent = ({ character, accent, x }: Drawn) => {
        const font = accent ? italic : roman;
        const ink = font.ink(character);
        if (ink === null) return null;
        const scale = share(accent) * size;
        return {
          left: x - ink.left * scale,
          right: x + (font.width(character) + ink.right) * scale,
          top: ink.top * scale,
          bottom: ink.bottom * scale,
        };
      };
      return lines.slice(1).some((line, index) => {
        const above = lines[index] ?? [];
        const apart = Math.min(LINE, LINE + descent(above) - descent(line)) * size;
        return above.some((one) =>
          line.some((other) => {
            const [a, b] = [extent(one), extent(other)];
            if (a === null || b === null || a.right <= b.left || b.right <= a.left) return false;
            return a.bottom + b.top >= apart;
          }),
        );
      });
    });
    expect(touching).toEqual([]);
  });
});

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

  it('is never under what the italic draws', () => {
    const short = titles
      .map((title) => accentedText(title).accent)
      .filter((accent) => italicWidth(accent) > accentWidth(accent));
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
    expect(wordsOf('Pourquoi <i>tu arrêtes\u202f?</i>')).toEqual([
      'Pourquoi',
      'tu',
      'arrêtes\u202f?',
    ]);
    expect(wordsOf('Check-in du jour')).toEqual(['Check-in', 'du', 'jour']);
  });
});

describe('titleScale', () => {
  const at = (title: string, width: number, fontScale: number) =>
    titleScale({ title, fontSize: 42, room: width - 40, fontScale, cap: maxFontScale.title });

  it('follows the text size up to the cap', () => {
    expect(at('Journal', 390, 0.85)).toBe(0.85);
    expect(at('Journal', 390, 1)).toBe(1);
    expect(at('Journal', 390, 1.2)).toBe(1.2);
    expect(at('Journal', 390, 2)).toBe(maxFontScale.title);
  });

  // Larger, the welcome title pushes the button under it out of a small screen at 2.0.
  it('lets no title get larger than the welcome title, which does not grow', () => {
    const caps = {
      screenTitle: maxFontScale.title,
      heading: maxFontScale.heading,
      planWord: maxFontScale.planWord,
      currentRankName: maxFontScale.currentRankName,
      unlockRankName: maxFontScale.unlockRankName,
    };
    expect(maxFontScale.welcomeTitle).toBe(1);
    for (const type of [
      'screenTitle',
      'heading',
      'planWord',
      'currentRankName',
      'unlockRankName',
    ] as const) {
      expect(typography[type].fontSize * caps[type]).toBeLessThanOrEqual(
        typography.welcomeTitle.fontSize,
      );
    }
  });

  it('stops where the longest word fills the line', () => {
    const scale = at('Verrouillage', 320, 2);
    expect(scale).toBeLessThan(maxFontScale.title);
    expect(42 * scale * wordWidth('Verrouillage')).toBeCloseTo(280);
  });

  it('shows every title at its own size on a 360 point screen', () => {
    expect(titles.filter((title) => sizeAt(title, 1) < typography.screenTitle.fontSize)).toEqual(
      [],
    );
  });

  // Titles had 28 points before, and twice that at a text scale of 2.0.
  it('keeps large text large on a 360 point screen', () => {
    for (const title of titles) expect(sizeAt(title, 2)).toBeGreaterThan(42);
  });
});

// The padding of a title, which gives the italic and the accents the room they need.
describe('accentRoom', () => {
  const letters = [...new Set(titles.flatMap((title) => [...accentedText(title).accent]))]
    .filter((character) => character.trim() !== '')
    .map((character) => italic.ink(character));
  const most = (side: 'top' | 'bottom' | 'left' | 'right') =>
    Math.max(...letters.map((ink) => ink?.[side] ?? 0)) * accentType.scale;

  it('holds what the italic draws past the ends of a line', () => {
    expect(most('left')).toBeLessThanOrEqual(accentRoom.left);
    // The negative letter spacing after the last letter also brings the edge closer.
    const spacingAfter = -accentType.tracking * accentType.scale;
    expect(most('right') + spacingAfter).toBeLessThanOrEqual(accentRoom.right);
  });

  // With a line height under the height of the fonts, each platform puts the baseline elsewhere:
  // iOS keeps the whole descent of the tallest font and takes what is missing from the top, Android
  // takes half on each side (CustomLineHeightSpan).
  it('holds the accents of capitals and the tails, on both platforms', () => {
    const { ascent, descent } = {
      ascent: italic.ascent * accentType.scale,
      descent: italic.descent * accentType.scale,
    };
    const capital = Math.max(...['À', 'Â', 'É'].map((letter) => roman.ink(letter)?.top ?? 0));
    const iosBaseline = LINE - descent;
    const androidBaseline = ascent - (ascent + descent - LINE) / 2;

    expect(capital - iosBaseline).toBeLessThanOrEqual(accentRoom.top);
    expect(capital - androidBaseline).toBeLessThanOrEqual(accentRoom.top);
    expect(most('bottom') - (LINE - androidBaseline)).toBeLessThanOrEqual(accentRoom.bottom);
    expect(most('bottom') - (LINE - iosBaseline)).toBeLessThanOrEqual(accentRoom.bottom);
  });

  // "If" and "then", which are the italic at its own size.
  it('holds the two words of a plan, on both platforms', () => {
    const { fontSize, lineHeight } = typography.planWord;
    const line = lineHeight / fontSize;
    const baselines = [
      line - italic.descent,
      italic.ascent - (italic.ascent + italic.descent - line) / 2,
    ];
    for (const language of ['fr', 'en'] as const) {
      const { t } = createI18n(language);
      for (const word of [t('onboarding.plan.if'), t('onboarding.plan.then')]) {
        const inks = [...word].map((letter) => italic.ink(letter));
        const past = (side: 'top' | 'bottom') => Math.max(...inks.map((ink) => ink?.[side] ?? 0));
        expect(inks[0]?.left).toBeLessThanOrEqual(accentRoom.left);
        expect(inks.at(-1)?.right).toBeLessThanOrEqual(accentRoom.right);
        for (const baseline of baselines) {
          expect(past('top') - baseline).toBeLessThanOrEqual(accentRoom.top);
          expect(past('bottom') - (line - baseline)).toBeLessThanOrEqual(accentRoom.bottom);
        }
      }
    }
  });

  // Any word can start or end a line. A scroll cuts what goes past titleBleed there.
  it('leans out of a line by less than a scroll leaves', () => {
    const { t: french } = createI18n('fr');
    const { t: english } = createI18n('en');
    const largest = {
      screenTitle: typography.screenTitle.fontSize * maxFontScale.title,
      welcomeTitle: typography.welcomeTitle.fontSize * maxFontScale.welcomeTitle,
      unlockRankName: typography.unlockRankName.fontSize * maxFontScale.unlockRankName,
      currentRankName: typography.currentRankName.fontSize * maxFontScale.currentRankName,
    };
    const shown = [
      ...titles.map((title) => ({ title, size: largest.screenTitle })),
      ...[french, english].flatMap((translate) => [
        { title: translate('onboarding.welcome.title'), size: largest.welcomeTitle },
        {
          title: translate('ranks.seal.title', { name: '', year: 'XVIII' }),
          size: largest.unlockRankName,
        },
      ]),
    ];
    const cut = shown.flatMap(({ title, size }) =>
      measured(title, roman)
        .filter(({ accent }) => accent)
        .filter(({ word }) => {
          const left = italic.ink(word.charAt(0))?.left ?? 0;
          const right =
            (italic.ink(word.charAt(word.length - 1))?.right ?? 0) - accentType.tracking;
          return Math.max(left, right) * accentType.scale * size > titleBleed;
        })
        .map(({ word }) => word),
    );
    expect(cut).toEqual([]);
  });
});
