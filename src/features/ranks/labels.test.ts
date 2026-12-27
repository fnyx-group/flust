import {
  rankGrid,
  rankProgress,
  RANKS,
  rankStanding,
  sealStanding,
  unlockFromIds,
  type RankUnlock,
} from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import type { WeekDayStatus } from '@/domain/week';
import { graduationOf } from '@/features/ranks/graduation';
import {
  circleGroups,
  circleName,
  circleRowText,
  currentRankText,
  rankCellText,
  spokenWeek,
  unlockText,
  upcomingText,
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
    expect(circleName(french, 2)).toBe('Cercle du Passage');
    expect(circleName(english, 4)).toBe('Circle of the Horizon');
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
      circle: 'Cercle de la Naissance',
      name: 'Premier rang',
      total: 'Premier jour',
      target: '24 heures',
      left: `Source dans 16${NBSP}h${NBSP}20`,
    });
    expect(text.rank.id).toBe('novice');
    expect(text.spokenLabel).toBe(
      'Premier rang, Source dans 16 heures 20 minutes, cercle 1, Naissance',
    );
  });

  it('shows the current rank, the total and the days left to the next one', () => {
    const text = currentRankText(french, rankStanding(journey, [], start + 32 * MS_PER_DAY));
    expect(text).toMatchObject({
      unlocked: true,
      circle: 'Cercle du Passage',
      name: 'Estuaire',
      total: '32 jours cumulés',
      target: '45 jours',
      left: 'Encore 13 jours avant Rivage.',
      spokenLabel:
        'Estuaire, cercle 2, Passage, 32 jours cumulés sur 45, Encore 13 jours avant Rivage.',
    });
  });

  it('leaves out a total of zero, when a kept rank has no whole day left', () => {
    const late = journeyOf(start, [start + 20 * MS_PER_HOUR]);
    const text = currentRankText(french, rankStanding(late, ['novice'], start + 25 * MS_PER_HOUR));
    expect(text).toMatchObject({ total: null, left: 'Encore 3 jours avant Ruisseau.' });
    expect(text.spokenLabel).not.toMatch(/\b0\b/);
  });

  it('uses the singular for one day left', () => {
    const standing = rankStanding(journey, [], start + 44 * MS_PER_DAY);
    expect(currentRankText(french, standing).left).toBe('Encore 1 jour avant Rivage.');
    expect(currentRankText(english, standing).left).toBe('1 day to go until Shore.');
  });

  it('counts toward the next yearly seal after the last rank', () => {
    const standing = rankStanding(journey, [], start + 400 * MS_PER_DAY);
    expect(currentRankText(english, standing)).toMatchObject({
      name: 'Ocean',
      sealed: false,
      circle: 'Circle of Infinity',
      total: '35 clean days since Ocean',
      target: '365 days',
      left: '330 days to go until year II.',
      spokenLabel:
        'Ocean, circle 5, Infinity, 35 of 365 clean days since Ocean, 330 days to go until year 2.',
    });
  });

  it('names the seal and speaks its year as a number', () => {
    const standing = rankStanding(journey, [], start + 800 * MS_PER_DAY);
    expect(currentRankText(french, standing)).toMatchObject({
      name: 'Océan, <i>an II</i>',
      sealed: true,
      total: "70 jours cumulés depuis l'an II",
      target: '365 jours',
      left: "Encore 295 jours avant l'an III.",
      spokenLabel:
        "Océan, an 2, cercle 5, Infini, 70 jours cumulés sur 365 depuis l'an 2, Encore 295 jours avant l'an 3.",
    });
  });

  it('says in its texts what the bar shows, from Ocean on', () => {
    const standing = rankStanding(journey, [], start + 800 * MS_PER_DAY);
    const { marks, filled } = graduationOf(standing);
    expect(filled).toBe(Math.floor((70 / 365) * marks));
  });
});

describe('the collection', () => {
  const progress = (days: number) => rankProgress([], days);

  it('counts the unlocked ranks of each circle, the current one included', () => {
    const texts = circleGroups(rankGrid(progress(47))).map(({ circle, cells }) =>
      circleRowText(french, circle, cells),
    );
    expect(texts.map(({ count }) => count)).toEqual([
      '3 sur 3',
      '3 sur 3',
      '0 sur 3',
      '0 sur 2',
      '0 sur 1',
    ]);
    expect(texts[1]).toMatchObject({ name: 'Passage', spokenLabel: 'cercle 2, Passage, 3 sur 3' });
  });

  it('names the next rank with its total, then the next yearly seal', () => {
    expect(upcomingText(french, progress(0), null).text).toBe(
      'Prochain rang, Source à 1 jour cumulé.',
    );
    expect(upcomingText(french, progress(47), null).text).toBe(
      'Prochain rang, Écume à 60 jours cumulés.',
    );
    const last = upcomingText(french, progress(800), sealStanding(800, 2));
    expect(last.text).toContain('III');
    expect(last.text).toContain('1095');
    expect(last.spoken).not.toContain('III');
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
    ['watcher', 'Fleuve', 'Fleuve, cercle 2, débloqué, 14 jours'],
    ['sorcerer', 'Rivage', 'Rivage, cercle 2, rang actuel, 45 jours'],
    ['white-mage', 'Écume', 'Écume, cercle 3, prochain rang, verrouillé, 60 jours'],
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

  it('marks Ocean with its seal and speaks the year', () => {
    const cell = rankGrid(rankProgress([], 800)).at(-1);
    if (cell === undefined) throw new Error('No cell');
    expect(rankCellText(french, cell, 2)).toEqual({
      name: 'Océan',
      sealed: true,
      spokenLabel: 'Océan, an 2, cercle 5, rang actuel, 365 jours',
    });
  });

  it('uses the singular for the first rank threshold', () => {
    expect(rankCellText(english, cellOf('novice')).spokenLabel).toBe(
      'Source, circle 1, unlocked, 1 day',
    );
  });
});

describe('unlockText', () => {
  it('opens a circle on its first rank', () => {
    expect(unlockText(french, rankData(unlock('white-mage'), 60))).toEqual({
      label: 'Nouveau rang',
      name: 'Écume',
      circle: 'Cercle du Mouvement',
      line: "60 jours propres. Le cercle du Mouvement s'ouvre.",
      others: null,
      announcement: 'Nouveau rang, Écume, cercle 3, Mouvement',
    });
  });

  it('says only the days on the later ranks of a circle', () => {
    expect(unlockText(french, rankData(unlock('black-mage'), 30)).line).toBe('30 jours propres.');
    expect(unlockText(english, rankData(unlock('black-mage'), 30)).line).toBe('30 clean days.');
  });

  it('uses the singular on the first clean day', () => {
    expect(unlockText(french, rankData(unlock('novice'), 1)).line).toBe(
      "1 jour propre. Le cercle de la Naissance s'ouvre.",
    );
    expect(unlockText(english, rankData(unlock('novice'), 1)).line).toBe(
      '1 clean day. The circle of Beginnings opens.',
    );
  });

  it('lists the other ranks unlocked at the same time', () => {
    expect(unlockText(french, rankData(unlock('initiate', 'watcher'), 20)).others).toBe(
      'Aussi débloqué, Rivière',
    );
    expect(
      unlockText(french, rankData(unlock('apprentice', 'initiate', 'watcher'), 20)).others,
    ).toBe('Aussi débloqués, Ruisseau, Rivière');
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

  it('never says zero, and uses the singular for one', () => {
    const none = Array.from({ length: 7 }, (_, index) => day('lapse', index));
    expect(spokenWeek(french, none)).toBe('Les 7 derniers jours');
    expect(spokenWeek(english, none)).toBe('The last 7 days');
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

  it('has a label, the name with its year, and the days', () => {
    expect(
      unlockText(french, { kind: 'seal', rank: freeSoul, seal: 2, totalCleanDays: 730 }),
    ).toEqual({
      label: 'Nouveau sceau',
      name: 'Océan, <i>an II</i>',
      circle: "Cercle de l'Infini",
      line: '730 jours propres.',
      others: null,
      announcement: 'Nouveau sceau, Océan, an 2',
    });
    expect(
      unlockText(english, { kind: 'seal', rank: freeSoul, seal: 3, totalCleanDays: 1095 }).line,
    ).toBe('1095 clean days.');
  });

  it('names the seal on the rank screen when both are reached together', () => {
    const text = unlockText(french, rankData(unlock('scarlet-mage', 'free-soul'), 800, 2));
    expect(text.name).toBe('Océan, <i>an II</i>');
    expect(text.announcement).toBe('Nouveau rang, Océan, an 2, cercle 5, Infini');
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
