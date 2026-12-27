import { RANKS } from '@/domain/ranks';
import { endedStreakLine, keptRank, totalCard } from '@/features/lapse/labels';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const fr = createI18n('fr').t;
const en = createI18n('en').t;
const sorcerer = RANKS[5];

describe('summary cards', () => {
  const summary = {
    totalCleanDays: 47,
    endedStreak: { unit: 'days', days: 12 },
    rank: sorcerer,
    seal: null,
  } as const;

  it('show the total kept and the streak that ended', () => {
    expect(totalCard(fr, summary)).toEqual({
      value: '47',
      caption: 'jours propres, conservés',
      spoken: '47 jours propres, conservés',
    });
    expect(endedStreakLine(fr, summary)).toEqual({
      text: '12 jours sur cette série',
      spoken: '12 jours sur cette série',
    });
    expect(totalCard(en, { ...summary, totalCleanDays: 1 })?.caption).toBe(
      'clean day, still yours',
    );
  });

  it('show a streak shorter than a day in hours and minutes', () => {
    const short = { ...summary, endedStreak: { unit: 'hours', hours: 3, minutes: 5 } } as const;
    expect(endedStreakLine(en, short)).toEqual({
      text: '3h\u00a005m on this streak',
      spoken: '3 hours 5 minutes on this streak',
    });
  });

  it('leave the hours out under an hour', () => {
    const short = { ...summary, endedStreak: { unit: 'hours', hours: 0, minutes: 5 } } as const;
    expect(endedStreakLine(fr, short)).toEqual({
      text: '5\u00a0min sur cette série',
      spoken: '5 minutes sur cette série',
    });
  });

  it('say nothing of a zero', () => {
    const none = { unit: 'hours', hours: 0, minutes: 0 } as const;
    expect(totalCard(fr, { ...summary, totalCleanDays: 0 })).toBeNull();
    expect(endedStreakLine(fr, { ...summary, endedStreak: none })).toBeNull();
  });

  it('name the rank kept, when there is one', () => {
    expect(keptRank(fr, summary)).toEqual({
      text: 'Ton rang reste Rivage.',
      spoken: 'Ton rang reste Rivage.',
    });
    expect(keptRank(en, { ...summary, rank: null })).toBeNull();
  });

  it('name the yearly seal kept with Ocean, spoken as a number', () => {
    expect(keptRank(fr, { ...summary, rank: RANKS[11], seal: 2 })).toEqual({
      text: 'Ton rang reste Océan, an II.',
      spoken: 'Ton rang reste Océan, an 2.',
    });
    expect(keptRank(en, { ...summary, rank: RANKS[11], seal: 1 })?.text).toBe(
      "You're still at Ocean.",
    );
  });
});
