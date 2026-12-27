import {
  rankGrid,
  rankProgress,
  RANKS,
  rankStanding,
  unlockFromIds,
  type RankUnlock,
} from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import type { WeekDayStatus } from '@/domain/week';
import {
  circleGroups,
  circleName,
  currentRankText,
  rankCellText,
  spokenWeek,
  unlockText,
  weekdayInitial,
} from '@/features/ranks/labels';
import { romanNumeral } from '@/features/shared/rank-labels';
import { createI18n } from '@/lib/i18n';
import { journeyOf } from '@test/arbitraries';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en').t;
const french = createI18n('fr').t;
const NBSP = ' ';

const start = Date.UTC(2026, 0, 1, 8);
const journey = journeyOf(start);

function rankData(value: RankUnlock, totalCleanDays: number, seal: number | null = null) {
  return { kind: 'rank', unlock: value, seal, totalCleanDays } as const;
}

function unlock(...ids: string[]) {
  const value = unlockFromIds(ids);
  if (value === null) throw new Error('Unknown rank ids');
  return value;
}

describe('circle headers', () => {
  it('show the circle number in Roman numerals and its full name', () => {
    expect(romanNumeral(2)).toBe('II');
    expect(romanNumeral(5)).toBe('V');
    expect(circleName(french, 2)).toBe("Cercle de l'Ombre");
    expect(circleName(english, 4)).toBe('Circle of the Crown');
  });
});

describe('circleGroups', () => {
  it('puts every rank under its circle, in order', () => {
    const groups = circleGroups(rankGrid(rankProgress([], 47)));
    expect(groups.map((group) => group.circle)).toEqual([1, 2, 3, 4, 5]);
    expect(groups.flatMap((group) => group.cells.map((cell) => cell.rank.id))).toEqual(
      RANKS.map((rank) => rank.id),
    );
    for (const group of groups) {
      expect(group.cells.every((cell) => cell.rank.circle === group.circle)).toBe(true);
    }
  });
});

describe('currentRankText', () => {
  it('shows the first rank, locked, with the time left before day one', () => {
    const standing = rankStanding(journey, [], start + 7 * MS_PER_HOUR + 40 * MS_PER_MINUTE);
    const text = currentRankText(french, standing);
    expect(text).toMatchObject({
      unlocked: false,
      circle: "Cercle de l'Éveil",
      name: 'Premier rang',
      detail: `Novice dans 16${NBSP}h${NBSP}20`,
      total: '0 jour propre en tout',
      target: 'Novice à 1',
    });
    expect(text.rank.id).toBe('novice');
    expect(text.spokenLabel).toBe(
      'Premier rang, Novice dans 16 heures 20 minutes, cercle 1, Éveil',
    );
  });

  it('shows the current rank and the days left to the next one', () => {
    const text = currentRankText(french, rankStanding(journey, [], start + 32 * MS_PER_DAY));
    expect(text).toMatchObject({
      unlocked: true,
      circle: "Cercle de l'Ombre",
      name: 'Mage noir',
      detail: 'Prochain rang dans 13 jours',
      total: '32 jours propres en tout',
      target: 'Sorcier à 45',
      spokenLabel: 'Mage noir, cercle 2, Ombre, Prochain rang dans 13 jours',
    });
  });

  it('uses the singular for one day left', () => {
    const standing = rankStanding(journey, [], start + 44 * MS_PER_DAY);
    expect(currentRankText(french, standing).detail).toBe('Prochain rang dans 1 jour');
    expect(currentRankText(english, standing).detail).toBe('Next rank in 1 day');
  });

  it('counts toward the next yearly seal after the last rank', () => {
    const standing = rankStanding(journey, [], start + 400 * MS_PER_DAY);
    expect(currentRankText(english, standing)).toMatchObject({
      name: 'Free soul',
      sealed: false,
      circle: 'Circle of the Absolute',
      detail: 'Year II in 330 days',
      total: '400 clean days in total',
      target: 'Year II at 730',
    });
  });

  it('names the seal and speaks its year as a number', () => {
    const standing = rankStanding(journey, [], start + 800 * MS_PER_DAY);
    expect(currentRankText(french, standing)).toMatchObject({
      name: 'Âme libre, an II',
      sealed: true,
      detail: 'An III dans 295 jours',
      target: 'An III à 1095',
      spokenLabel: 'Âme libre, an 2, cercle 5, Absolu, An 3 dans 295 jours',
    });
  });
});

describe('rankCellText', () => {
  const cells = rankGrid(rankProgress([], 47));
  const cellOf = (id: string) => {
    const cell = cells.find((candidate) => candidate.rank.id === id);
    if (cell === undefined) throw new Error(`No cell for ${id}`);
    return cell;
  };

  it.each([
    ['watcher', 'Veilleur', 'Veilleur, cercle 2, débloqué, 14 jours'],
    ['sorcerer', 'Sorcier', 'Sorcier, cercle 2, rang actuel, 45 jours'],
    ['white-mage', 'Mage blanc', 'Mage blanc, cercle 3, prochain rang, verrouillé, 60 jours'],
    ['silver-mage', '???', 'Rang verrouillé, cercle 3, verrouillé, 90 jours'],
  ])('labels %p in French', (id, name, spokenLabel) => {
    expect(rankCellText(french, cellOf(id))).toEqual({ name, sealed: false, spokenLabel });
  });

  it('labels a hidden rank in English', () => {
    expect(rankCellText(english, cellOf('free-soul'))).toEqual({
      name: '???',
      sealed: false,
      spokenLabel: 'Locked rank, circle 5, locked, 365 days',
    });
  });

  it('marks Free soul with its seal and speaks the year', () => {
    const cell = rankGrid(rankProgress([], 800)).at(-1);
    if (cell === undefined) throw new Error('No cell');
    expect(rankCellText(french, cell, 2)).toEqual({
      name: 'Âme libre',
      sealed: true,
      spokenLabel: 'Âme libre, an 2, cercle 5, rang actuel, 365 jours',
    });
  });

  it('uses the singular for the first rank threshold', () => {
    expect(rankCellText(english, cellOf('novice')).spokenLabel).toBe(
      'Novice, circle 1, unlocked, 1 day',
    );
  });
});

describe('unlockText', () => {
  it('opens a circle on its first rank', () => {
    expect(unlockText(french, rankData(unlock('white-mage'), 60))).toEqual({
      label: 'Nouveau rang',
      name: 'Mage blanc',
      circle: 'Cercle de la Lumière',
      line: "60 jours propres. Le cercle de la Lumière s'ouvre.",
      others: null,
      announcement: 'Nouveau rang, Mage blanc, cercle 3, Lumière',
    });
  });

  it('moves forward within a circle on its later ranks', () => {
    expect(unlockText(french, rankData(unlock('black-mage'), 30)).line).toBe(
      "30 jours propres. Tu avances dans le cercle de l'Ombre.",
    );
    expect(unlockText(english, rankData(unlock('black-mage'), 30)).line).toBe(
      '30 clean days. You move forward in the circle of Shadow.',
    );
  });

  it('uses the singular on the first clean day', () => {
    expect(unlockText(french, rankData(unlock('novice'), 1)).line).toBe(
      "1 jour propre. Le cercle de l'Éveil s'ouvre.",
    );
    expect(unlockText(english, rankData(unlock('novice'), 1)).line).toBe(
      '1 clean day. The circle of Awakening opens.',
    );
  });

  it('lists the other ranks unlocked at the same time', () => {
    expect(unlockText(french, rankData(unlock('initiate', 'watcher'), 20)).others).toBe(
      'Aussi débloqué, Initié',
    );
    expect(
      unlockText(french, rankData(unlock('apprentice', 'initiate', 'watcher'), 20)).others,
    ).toBe('Aussi débloqués, Apprenti, Initié');
  });

  it('has a line for every rank in both languages', () => {
    for (const t of [french, english]) {
      for (const rank of RANKS) {
        expect(unlockText(t, rankData(unlock(rank.id), rank.threshold)).line).not.toMatch(
          /ranks\./,
        );
      }
    }
  });
});

describe('spokenWeek', () => {
  const day = (status: WeekDayStatus, index: number) => ({ day: index, status });

  it('counts the clean days of the week', () => {
    const week = (['lapse', 'clean', 'clean', 'clean', 'clean', 'clean', 'today'] as const).map(
      day,
    );
    expect(spokenWeek(english, week)).toBe('5 clean days in the last 7');
    expect(spokenWeek(french, week)).toBe('5 jours propres sur les 7 derniers');
  });

  it('follows French plurals, where 0 and 1 are singular', () => {
    const none = Array.from({ length: 7 }, (_, index) => day('lapse', index));
    expect(spokenWeek(french, none)).toBe('0 jour propre sur les 7 derniers');
    expect(spokenWeek(english, none)).toBe('0 clean days in the last 7');
    expect(spokenWeek(english, [day('clean', 0)])).toBe('1 clean day in the last 7');
  });
});

describe('weekdayInitial', () => {
  // Exact letters belong to the platform's locale data; flust decides the weekday.
  it('names the weekday of the local day, whatever the device time zone', () => {
    // 2026-01-19 was a Monday.
    const monday = Date.UTC(2026, 0, 19) / MS_PER_DAY;
    expect(weekdayInitial('en', monday)).toBe('M');
    expect(weekdayInitial('en', monday + 2)).toBe('W');
    expect(weekdayInitial('fr', monday + 2)).toBe('M');
    expect(weekdayInitial('fr', monday + 6)).toBe('D');
  });
});

describe('unlockText for a yearly seal', () => {
  const freeSoul = unlock('free-soul').highest;

  it('is lighter: a label, the name with its year, and one more year', () => {
    expect(
      unlockText(french, { kind: 'seal', rank: freeSoul, seal: 2, totalCleanDays: 730 }),
    ).toEqual({
      label: 'Nouveau sceau',
      name: 'Âme libre, <i>an II</i>',
      circle: "Cercle de l'Absolu",
      line: '730 jours propres. Une année de plus.',
      others: null,
      announcement: 'Nouveau sceau, Âme libre, an 2',
    });
    expect(
      unlockText(english, { kind: 'seal', rank: freeSoul, seal: 3, totalCleanDays: 1095 }).line,
    ).toBe('1095 clean days. One more year.');
  });

  it('names the seal on the rank screen when both are reached together', () => {
    const text = unlockText(french, rankData(unlock('scarlet-mage', 'free-soul'), 800, 2));
    expect(text.name).toBe('Âme libre, <i>an II</i>');
    expect(text.announcement).toBe('Nouveau rang, Âme libre, an 2, cercle 5, Absolu');
  });
});

describe('romanNumeral', () => {
  it('writes circles and years', () => {
    expect([1, 2, 4, 5, 9, 14, 40, 90, 400, 1994].map(romanNumeral)).toEqual([
      'I',
      'II',
      'IV',
      'V',
      'IX',
      'XIV',
      'XL',
      'XC',
      'CD',
      'MCMXCIV',
    ]);
  });
});
