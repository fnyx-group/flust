import { createI18n } from '@/lib/i18n';
import en from '@/lib/i18n/locales/en.json';
import fr from '@/lib/i18n/locales/fr.json';
import { noteListDay } from '@/features/journal/labels';
import { formatHour, formatMinute } from '@/features/shared/time-picker/format';
import { accentedText, plainText } from '@/ui/accent';
import { LINE_SHARE } from '@/ui/keyboard-screen';
import {
  accentType,
  fonts,
  largeTextScale,
  maxFontScale,
  sizes,
  spacing,
  typography,
} from '@/ui/theme';

import { fontOf, type FontFamily } from './font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

function valuesOf(value: object): string[] {
  return Object.values(value).flatMap((child) =>
    typeof child === 'object' && child !== null ? valuesOf(child as object) : [String(child)],
  );
}

function missing(family: FontFamily, texts: readonly string[]): string[] {
  const font = fontOf(family);
  return [...new Set(texts.join(''))].filter((character) => !font.has(character));
}

const locales = [
  ['fr', valuesOf(fr)],
  ['en', valuesOf(en)],
] as const;

const INTERFACE = [fonts.regular, fonts.medium, fonts.semiBold, fonts.bold];

// A character that a font does not have is drawn with another font of the phone, which stands out
// in a title and can change the height of a line.
describe.each(locales)('the bundled fonts in %s', (language, texts) => {
  it.each(INTERFACE)('%s has every character of the translations', (family) => {
    expect(
      missing(family, [...texts.map(plainText), '\u2019\u202f\u00a0\u20110123456789']),
    ).toEqual([]);
  });

  it('the italic has every character of the marked parts and of the streak units', () => {
    const { t } = createI18n(language);
    const marked = texts.map((text) => accentedText(text).accent.replaceAll('\u202f', '\u00a0'));
    const units = [1, 2].flatMap((count) => [
      t('home.streak.dayUnit', { count }),
      t('home.streak.hourUnit', { count }),
    ]);
    const capitals = 'IVXLCDM';
    const days = '0123456789';
    expect(marked.filter((text) => text !== '').length).toBeGreaterThan(20);
    expect(missing(fonts.accent, [...marked, ...units, capitals, days, '\u2019'])).toEqual([]);
  });

  it('the mono has every character of the markers, in capitals', () => {
    const { t } = createI18n(language);
    const days = Array.from({ length: 366 }, (_, day) => noteListDay(language, 20_000 + day));
    const markers = [
      t('ranks.unlocked.label'),
      t('ranks.seal.label'),
      t('emergency.plan'),
      t('emergency.plans'),
      t('home.rank.first'),
      ...([1, 2, 3, 4, 5] as const).map((circle) => t(`ranks.circleNames.${circle}`)),
      ...days.map(({ month }) => month),
    ];
    expect(
      missing(
        fonts.mono,
        markers.map((text) => text.toLocaleUpperCase(language)),
      ),
    ).toEqual([]);
  });
});

describe('the marks of the italic part', () => {
  it.each(locales)('are whole, once at most, and around a part only in %s', (_, texts) => {
    const wrong = texts
      .filter((text) => /[<>]/.test(text))
      .filter((text) => {
        const { before, accent, after } = accentedText(text);
        return accent.trim() !== accent || accent === '' || before + after === '';
      });
    expect(wrong).toEqual([]);
  });

  // Anywhere else, the marks would show as text: a title goes through Title or plainText.
  it('are on titles only', () => {
    const marked = (value: object, path = ''): string[] =>
      Object.entries(value).flatMap(([key, child]) =>
        typeof child === 'object' && child !== null
          ? marked(child as object, `${path}${key}.`)
          : String(child).includes('<')
            ? [path + key]
            : [],
      );
    const keys = [...new Set([...marked(fr), ...marked(en)])];
    // A title can have one text for each reason.
    const title = /([tT]itle(New|Edit|\.[a-z-]+)?|\.erasing|\.restoring)$/;
    expect(keys.filter((key) => !title.test(key))).toEqual([]);
  });
});

describe('the end of a title', () => {
  const textsOf = (value: object, path = ''): [string, string][] =>
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'object' && child !== null
        ? textsOf(child as object, `${path}${key}.`)
        : [[path + key, String(child)]],
    );

  // The name of the rank Ocean with its year is a name, not a sentence.
  const NAMES = ['ranks.seal.title'];
  const DATA_SCREENS = /^(backup|restore|export|erase)\./;

  it.each([
    ['French', fr],
    ['English', en],
  ])('has a full stop or a question mark after an italic part, in %s', (_, texts) => {
    const wrong = textsOf(texts).filter(
      ([key, text]) =>
        text.includes('<i>') &&
        !NAMES.includes(key) &&
        !DATA_SCREENS.test(key) &&
        !/[.?]<\/i>$/.test(text),
    );
    expect(wrong).toEqual([]);
  });
});

const LARGEST = 2;

describe('figures', () => {
  const tabular = Object.entries(typography).filter(([, type]) => 'fontVariant' in type);

  it.each(tabular)('of %s have one width', (_, { fontFamily }) => {
    const font = fontOf(fontFamily);
    expect(font.features).toContain('tnum');
    const widths = [...'0123456789'].map((figure) => font.width(figure, { tabular: true }));
    // The files round the 4 one or two units of 2048 narrower: under a tenth of a point at the size
    // of the streak.
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.001);
  });

  // Seven days share a 360 point screen, less its padding and the thin one of the calendar.
  it('of a calendar day fit their dot at its largest, inside the ring of today too', () => {
    const cell = (360 - 2 * spacing.screen - 2 * spacing.xxs) / 7;
    const inside = cell - 2 * spacing.xxs;
    const width = (family: FontFamily) =>
      fontOf(family).width('30', { tabular: true }) *
      typography.calendarDay.fontSize *
      maxFontScale.calendarDay;
    expect(width(fonts.semiBold)).toBeLessThanOrEqual(inside);
    expect(width(typography.calendarDay.fontFamily)).toBeLessThanOrEqual(
      inside - 2 * sizes.weekDayToday,
    );
  });

  // Beside its note, in a column that grows with the text size, up to where the date goes over it.
  it('of the day of a note fit their column and their line, with the month under them', () => {
    const { fontFamily, fontSize, lineHeight } = typography.entryDay;
    const font = fontOf(fontFamily);
    // iOS keeps the descent of the font under a line this tight, and cuts at its top.
    const above = lineHeight / fontSize - font.descent;
    for (let day = 1; day <= 31; day += 1) {
      expect(font.width(String(day)) * fontSize).toBeLessThanOrEqual(sizes.entryDate);
      for (const figure of String(day)) expect(font.ink(figure)?.top).toBeLessThanOrEqual(above);
    }
    const marker = typography.marker;
    for (const language of ['fr', 'en']) {
      for (let day = 0; day < 366; day += 1) {
        const { month } = noteListDay(language, 20_000 + day);
        const width =
          fontOf(marker.fontFamily).width(month.toLocaleUpperCase(language)) * marker.fontSize +
          month.length * marker.letterSpacing;
        expect(width).toBeLessThanOrEqual(sizes.entryDate);
      }
    }
  });

  // The wheels of the reminder time: 76 points for a number, 88 for AM and PM (time-wheel-sheet.tsx).
  it('of a wheel fit its width at its largest', () => {
    const { fontFamily, fontSize } = typography.wheelSelected;
    const width = (text: string) =>
      fontOf(fontFamily).width(text, { tabular: true }) * fontSize * maxFontScale.wheel;
    const hours = Array.from({ length: 24 }, (_, hour) => formatHour('fr', hour, false));
    for (const text of [...hours, formatMinute(55)]) expect(width(text)).toBeLessThan(76);
    for (const text of ['AM', 'PM']) expect(width(text)).toBeLessThan(88);
  });

  // Two steppers side by side on a 360 point screen, where the value has a line of its own.
  it('of a time stepper fit its card, whole in French and without a broken word in English', () => {
    const { fontFamily, fontSize } = typography.stepperValue;
    const card = (360 - 2 * spacing.screen - spacing.m) / 2 - 2 * spacing.m;
    const width = (text: string, scale: number) =>
      fontOf(fontFamily).width(text, { tabular: true }) * fontSize * scale;
    for (let hour = 0; hour < 24; hour += 1) {
      const twelve = formatHour('en', hour, true);
      expect(width(formatHour('fr', hour, false), LARGEST)).toBeLessThanOrEqual(card);
      expect(width(twelve, 1)).toBeLessThanOrEqual(card);
      for (const word of twelve.split(' ')) {
        expect(width(word, LARGEST)).toBeLessThanOrEqual(card);
      }
    }
    expect(2 * sizes.stepButton + spacing.m).toBeLessThanOrEqual(card);
  });

  // The days that a lapse keeps, beside the emblem up to three digits, then above it.
  it('of the lapse summary fit their card on a small screen at their largest', () => {
    const { fontFamily, fontSize, letterSpacing } = typography.summaryNumber;
    const card = 320 - 2 * spacing.screen - 2 * spacing.card;
    const width = (text: string) =>
      (fontOf(fontFamily).width(text) * fontSize + text.length * letterSpacing) *
      maxFontScale.lapseSummary;
    expect(width('888')).toBeLessThanOrEqual(card - spacing.m - sizes.lapseEmblem);
    expect(width('8888')).toBeLessThanOrEqual(card);
  });
});

// The buttons that have an icon. Above the large text scale it is not drawn.
describe.each(['fr', 'en'] as const)('the labels beside an icon in %s', (language) => {
  const { t } = createI18n(language);
  const labels = [
    t('home.urgeButton'),
    t('emergency.held'),
    t('checkIn.save'),
    t('lapse.save'),
    t('journal.empty.action'),
    t('backup.save'),
    t('restore.choose'),
    t('restore.restore'),
    t('restore.restoringButton'),
    t('export.export'),
    t('erase.continue'),
    t('erase.failed.retry'),
    t('erase.filterLeft.retry'),
    t('discreet.apply'),
    t('help.directory'),
    t('lock.unlock'),
    t('lock.usePasscode'),
    t('errors.report.share'),
    t('errors.fallback.retry'),
    t('errors.safeMode.retry'),
    t('errors.notFound.home'),
    t('onboarding.welcome.start'),
    t('ranks.unlocked.continue'),
  ];
  const { fontFamily, fontSize, letterSpacing } = typography.button;
  const width = (text: string) =>
    fontOf(fontFamily).width(text) * fontSize + text.length * letterSpacing;
  const room = (screenWidth: number) =>
    screenWidth - 2 * spacing.screen - 2 * (sizes.buttonIconInset + sizes.icon + spacing.xs);

  it.each(labels)('"%s" is on one line, and keeps its words whole as it grows', (label) => {
    expect(width(label)).toBeLessThanOrEqual(room(360));
    const words = label.split(' ').map((word) => width(word) * largeTextScale);
    expect(Math.max(...words)).toBeLessThanOrEqual(room(320));
  });
});

it('counts a line of a field at its real height or a little more', () => {
  for (const { fontFamily } of [typography.row, typography.bodyLarge]) {
    const { ascent, descent } = fontOf(fontFamily);
    expect(LINE_SHARE).toBeGreaterThanOrEqual(ascent + descent);
    expect(LINE_SHARE).toBeLessThan(ascent + descent + 0.15);
  }
});

it('draws the italic part from the accent font', () => {
  expect(accentType.fontFamily).toBe(fonts.accent);
});
