import { rankStanding } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import { counterParts, currentParts, homeRankText, spokenCounter } from '@/features/home/labels';
import { createI18n } from '@/lib/i18n';
import { HEADER_MARK } from '@/ui/brand/brand-header';
import { sizes, spacing, typography } from '@/ui/theme';
import { journeyOf } from '@test/arbitraries';
import { fontOf } from '@test/font-file';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en').t;
const french = createI18n('fr').t;
const NBSP = ' ';

const start = Date.UTC(2026, 0, 1, 8);
const journey = journeyOf(start);
const firstDay = rankStanding(journey, [], start + 7 * MS_PER_HOUR + 40 * MS_PER_MINUTE + 30_000);
const shore = rankStanding(journey, [], start + 47.5 * MS_PER_DAY);
const ocean = rankStanding(journey, [], start + 400 * MS_PER_DAY);

describe('spokenCounter', () => {
  it('names the counter before its value', () => {
    expect(spokenCounter(english, { unit: 'days', days: 12 })).toBe('Current streak, 12 days');
    expect(spokenCounter(french, { unit: 'hours', hours: 7, minutes: 40 })).toBe(
      'Série en cours, 7 heures 40 minutes',
    );
  });
});

describe('counterParts', () => {
  it('shows days with their unit, and that no lapse cuts them', () => {
    expect(counterParts(french, { unit: 'days', days: 1 })).toEqual({
      number: '1',
      unit: 'jour',
      under: 'sans interruption',
    });
    expect(counterParts(english, { unit: 'days', days: 12 })).toEqual({
      number: '12',
      unit: 'days',
      under: 'without a break',
    });
  });

  it('shows hours with the minutes on a line of their own', () => {
    expect(counterParts(french, { unit: 'hours', hours: 7, minutes: 40 })).toEqual({
      number: '7',
      unit: 'heures',
      under: `et 40${NBSP}min`,
    });
    expect(counterParts(english, { unit: 'hours', hours: 1, minutes: 5 })).toEqual({
      number: '1',
      unit: 'hour',
      under: 'and 5 min',
    });
  });

  it('counts minutes under an hour, and never shows a zero', () => {
    const none = { unit: 'hours', hours: 0, minutes: 0 } as const;
    expect(currentParts(french, { unit: 'starting' })).toEqual({
      number: 'Ça',
      unit: 'commence',
      under: 'première minute',
    });
    // After a lapse, nothing starts from scratch.
    expect(currentParts(french, none)).toMatchObject({ number: 'Moins', unit: "d'une minute" });
    expect(currentParts(english, { unit: 'starting' })).toEqual({
      number: 'Just',
      unit: 'starting',
      under: 'first minute',
    });
    expect(currentParts(english, none)).toMatchObject({ number: 'Under', unit: 'a minute' });
    expect(counterParts(french, { ...none, minutes: 1 })).toEqual({
      number: '1',
      unit: 'minute',
      under: 'sans interruption',
    });
    expect(counterParts(french, { ...none, minutes: 40 })).toMatchObject({
      number: '40',
      unit: 'minutes',
    });
  });

  it('leaves out the minutes on the hour', () => {
    expect(counterParts(english, { unit: 'hours', hours: 3, minutes: 0 }).under).toBe(
      'without a break',
    );
  });
});

// The narrowest screen on which the home header must hold on one row at the default text size.
const NARROW_SCREEN = 360;

describe('home header width', () => {
  const { fontFamily, fontSize, letterSpacing } = typography.brandLockup;
  const name = english('app.name');
  const nameWidth = fontOf(fontFamily).width(name) * fontSize + name.length * letterSpacing;
  const brand = HEADER_MARK + spacing.s + nameWidth;
  const room = NARROW_SCREEN - 2 * spacing.screen - brand - spacing.m;
  const textWidth = (text: string) =>
    fontOf(typography.tag.fontFamily).width(text) * typography.tag.fontSize;

  it.each([
    ['fr', french],
    ['en', english],
  ] as const)('holds the brand and the filter chip on one row in %s', (_, t) => {
    const chips = [t('home.filterOn'), t('home.filterInactive'), t('home.filterUnconfirmed')];
    // The shield of the chip, its gap and its padding.
    const chipExtra = sizes.iconSmall + 6 + 2 * 14;

    for (const chip of chips) expect(textWidth(chip) + chipExtra).toBeLessThanOrEqual(room);
  });
});

describe('homeRankText', () => {
  it('shows the first rank locked, with the time left to it, before day one', () => {
    expect(homeRankText(french, firstDay)).toMatchObject({
      rank: { id: 'novice' },
      unlocked: false,
      name: 'Premier rang',
      circle: 'Premier jour',
      detail: `Source dans 16${NBSP}h${NBSP}20`,
      spokenLabel: 'Premier rang, Source dans 16 heures 20 minutes',
    });
    expect(homeRankText(english, firstDay).detail).toBe(`Source in 16h${NBSP}20m`);
  });

  it('gives the next rank alone when a kept rank has no whole day left', () => {
    const late = journeyOf(start, [start + 20 * MS_PER_HOUR]);
    const kept = rankStanding(late, ['novice'], start + 25 * MS_PER_HOUR);
    expect(homeRankText(french, kept).detail).toBe('Ruisseau à 3 jours cumulés');
    expect(homeRankText(english, kept).spokenLabel).toMatch(/Stream at 3 clean days$/);
  });

  it('shows the current rank, its circle and the total toward the next one', () => {
    expect(homeRankText(french, shore)).toMatchObject({
      rank: { id: 'sorcerer' },
      unlocked: true,
      name: 'Rivage',
      circle: 'Cercle du Passage',
      detail: '47 jours cumulés sur 60, puis Écume',
      spokenLabel: 'Rivage, Cercle du Passage, 47 jours cumulés sur 60, puis Écume',
    });
    expect(homeRankText(english, shore)).toMatchObject({
      name: 'Shore',
      detail: '47 of 60 clean days, then Foam',
    });
  });

  it('counts a single day in the singular', () => {
    const source = rankStanding(journey, [], start + 1.5 * MS_PER_DAY);
    expect(homeRankText(french, source).detail).toBe('1 jour cumulé sur 3, puis Ruisseau');
  });

  // The rank is kept, and the total is the real one.
  it('says the total after a lapse, even under the threshold of the rank', () => {
    const lapsed = journeyOf(start, [start + 45.9 * MS_PER_DAY, start + 46.8 * MS_PER_DAY]);
    const standing = rankStanding(lapsed, ['sorcerer'], start + 47 * MS_PER_DAY);
    expect(homeRankText(french, standing)).toMatchObject({
      name: 'Rivage',
      detail: '45 jours cumulés sur 60, puis Écume',
    });
  });

  it('counts toward the next yearly seal at Ocean', () => {
    expect(homeRankText(french, ocean)).toMatchObject({
      name: 'Océan',
      sealed: false,
      detail: '400 jours cumulés sur 730, puis An II',
      spokenLabel: "Océan, Cercle de l'Infini, 400 jours cumulés sur 730, puis An 2",
    });
  });

  it('names the yearly seal in Roman numerals, spoken as a number', () => {
    const sealed = rankStanding(journey, [], start + 1094.5 * MS_PER_DAY);
    expect(homeRankText(french, sealed)).toMatchObject({
      name: 'Océan, an II',
      sealed: true,
      detail: '1094 jours cumulés sur 1095, puis An III',
      spokenLabel: "Océan, an 2, Cercle de l'Infini, 1094 jours cumulés sur 1095, puis An 3",
    });
    expect(homeRankText(english, sealed).name).toBe('Ocean, year II');
  });
});
