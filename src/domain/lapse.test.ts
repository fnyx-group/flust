import * as fc from 'fast-check';

import { removeLapse } from '@/domain/journey';
import {
  defaultEarlierLapse,
  hasDetails,
  inSupportWindow,
  lapseBounds,
  lapseSummary,
  logLapse,
  NO_DETAILS,
  planToRestore,
  ranksKeptByLapse,
  SUPPORT_WINDOW_MS,
  undoDeadline,
  undoOffer,
  type LapseRecord,
} from '@/domain/lapse';
import { DEFAULT_PLAN, type Plan } from '@/domain/onboarding';
import { RANKS, rankStanding, withUnlocked } from '@/domain/ranks';
import { err } from '@/domain/result';
import { totalCleanDays } from '@/domain/streak';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import { journeyFrom, journeyInput, journeyOf, rankIds, unwrap } from '@test/arbitraries';
import { zoneOffsetAt } from '@test/zones';

const START = Date.UTC(2026, 0, 1, 8);
const NOW = START + 12 * MS_PER_DAY + 5 * MS_PER_HOUR + 30_500;
const UTC = () => 0;
const PARIS = zoneOffsetAt('Europe/Paris');

function record(recordedAt: number | null, at = START): LapseRecord {
  return { id: 1, at, recordedAt };
}

describe('logLapse', () => {
  it('adds a lapse at now or earlier in the current streak', () => {
    const journey = journeyOf(START, [START + MS_PER_DAY]);
    expect(unwrap(logLapse(journey, NOW, NOW)).lapses).toEqual([START + MS_PER_DAY, NOW]);
    expect(unwrap(logLapse(journey, START + MS_PER_DAY, NOW)).lapses).toHaveLength(2);
  });

  it('refuses a lapse before the last one, in the future or before the start', () => {
    const journey = journeyOf(START, [START + MS_PER_DAY]);
    expect(logLapse(journey, START + MS_PER_DAY - 1, NOW)).toEqual(err('lapse-before-last'));
    expect(logLapse(journey, NOW + 1, NOW)).toEqual(err('lapse-in-future'));
    expect(logLapse(journey, START - 1, NOW)).toEqual(err('lapse-before-start'));
    expect(logLapse(journey, Number.NaN, NOW)).toEqual(err('invalid-timestamp'));
  });

  it('is undone exactly by removing the same lapse, duplicates included', async () => {
    await fc.assert(
      fc.property(journeyInput, fc.double({ min: 0, max: 1, noNaN: true }), (input, position) => {
        const journey = journeyFrom(input);
        const from = journey.lapses.at(-1) ?? journey.start;
        const at = Math.floor(from + (input.now - from) * position);
        const logged = unwrap(logLapse(journey, at, input.now));
        expect(unwrap(removeLapse(logged, at))).toEqual(journey);
      }),
    );
  });
});

describe('lapseBounds', () => {
  it('goes from a minute after the start of the current streak to the current minute', () => {
    expect(lapseBounds(journeyOf(START), NOW)).toEqual({
      min: START + MS_PER_MINUTE,
      max: NOW - 30_500,
    });
    expect(lapseBounds(journeyOf(START, [START + MS_PER_DAY]), NOW)?.min).toBe(
      START + MS_PER_DAY + MS_PER_MINUTE,
    );
  });

  it('offers no earlier time during the first minute of the streak', () => {
    expect(lapseBounds(journeyOf(START, [NOW - 10_000]), NOW)).toBeNull();
    expect(lapseBounds(journeyOf(START, [NOW - 30_500 - MS_PER_MINUTE]), NOW)).toEqual({
      min: NOW - 30_500,
      max: NOW - 30_500,
    });
  });

  it('allows nothing while the clock is behind the streak start', () => {
    expect(lapseBounds(journeyOf(START, [NOW]), NOW - 1)).toBeNull();
  });

  it('never lets a lapse end a streak of nothing', async () => {
    await fc.assert(
      fc.property(journeyInput, (input) => {
        const journey = journeyFrom(input);
        const bounds = lapseBounds(journey, input.now);
        return bounds === null || bounds.min > (journey.lapses.at(-1) ?? journey.start);
      }),
    );
  });

  it('suggests an hour ago, within the streak', () => {
    const bounds = { min: START, max: NOW - 30_500 };
    expect(defaultEarlierLapse(bounds)).toBe(bounds.max - MS_PER_HOUR);
    expect(defaultEarlierLapse({ min: NOW - 10 * MS_PER_MINUTE, max: NOW })).toBe(
      NOW - 10 * MS_PER_MINUTE,
    );
  });
});

describe('lapseSummary', () => {
  it('keeps the total and shows the streak that ended', () => {
    const summary = unwrap(lapseSummary(journeyOf(START), NOW, [], NOW));
    expect(summary.totalCleanDays).toBe(12);
    expect(summary.endedStreak).toEqual({ unit: 'days', days: 12 });
    expect(summary.rank?.id).toBe('initiate');
  });

  it('shows a short streak in hours and minutes', () => {
    const last = NOW - 3 * MS_PER_HOUR - 20 * MS_PER_MINUTE;
    const summary = unwrap(lapseSummary(journeyOf(START, [last]), NOW, [], NOW));
    expect(summary.endedStreak).toEqual({ unit: 'hours', hours: 3, minutes: 20 });
  });

  it('counts a backdated lapse at its chosen time, without lowering the rank', () => {
    const journey = journeyOf(START);
    const at = START + 5 * MS_PER_DAY + MS_PER_HOUR;
    const summary = unwrap(lapseSummary(journey, at, ['novice', 'apprentice', 'initiate'], NOW));
    expect(summary.totalCleanDays).toBe(5 + 7);
    expect(summary.endedStreak).toEqual({ unit: 'days', days: 5 });
    expect(summary.rank?.id).toBe('initiate');
  });

  it('has no rank before the first one', () => {
    const summary = unwrap(lapseSummary(journeyOf(NOW - MS_PER_HOUR), NOW, [], NOW));
    expect(summary.rank).toBeNull();
  });

  it('passes on the reason a lapse time is refused', () => {
    expect(lapseSummary(journeyOf(START), NOW + 1, [], NOW)).toEqual(err('lapse-in-future'));
  });

  it('never shows more clean days than before, nor a lower rank than the stored one', async () => {
    await fc.assert(
      fc.property(
        journeyInput,
        rankIds,
        fc.double({ min: 0, max: 1, noNaN: true }),
        (input, ranks, position) => {
          const journey = journeyFrom(input);
          const from = journey.lapses.at(-1) ?? journey.start;
          const at = Math.floor(from + (input.now - from) * position);
          const summary = unwrap(lapseSummary(journey, at, ranks, input.now));
          const storedIndex = ranks.length - 1;
          const shownIndex = RANKS.findIndex((rank) => rank.id === summary.rank?.id);
          return (
            summary.totalCleanDays <= totalCleanDays(journey, input.now) &&
            shownIndex >= storedIndex
          );
        },
      ),
    );
  });
});

// Seven days are reached an hour ago, in the hours after a lapse, when no unlock screen opens: the
// third rank shows and is not stored. A second lapse, dated before that hour, takes the day back.
describe('a rank reached in the hours after a lapse', () => {
  const first = START + 6 * MS_PER_DAY + 2 * MS_PER_HOUR;
  const now = first + 25 * MS_PER_HOUR;
  const second = first + 23 * MS_PER_HOUR;
  const journey = journeyOf(START, [first]);
  const stored = ['novice', 'apprentice'] as const;

  it('is kept by the lapse that would take it away', () => {
    expect(rankStanding(journey, stored, now)).toMatchObject({ current: { id: 'initiate' } });
    expect(ranksKeptByLapse(journey, second, stored, 0, now)).toEqual({
      ranks: ['initiate'],
      seal: null,
    });
    expect(unwrap(lapseSummary(journey, second, stored, now))).toMatchObject({
      totalCleanDays: 6,
      rank: { id: 'initiate' },
    });
  });

  it('is left for its own screen when the lapse does not take it away', () => {
    expect(ranksKeptByLapse(journey, now, stored, 0, now)).toEqual({ ranks: [], seal: null });
  });

  it('keeps nothing for a lapse that is refused', () => {
    expect(ranksKeptByLapse(journey, first - 1, stored, 0, now)).toEqual({ ranks: [], seal: null });
  });

  it('keeps a yearly seal the same way', () => {
    const start = NOW - 730 * MS_PER_DAY - MS_PER_HOUR;
    const all = RANKS.map((rank) => rank.id);
    const kept = ranksKeptByLapse(journeyOf(start), NOW - 2 * MS_PER_HOUR, all, 0, NOW);
    expect(kept).toEqual({ ranks: [], seal: 2 });
    expect(ranksKeptByLapse(journeyOf(start), NOW - 2 * MS_PER_HOUR, all, 2, NOW).seal).toBeNull();
    // The total still reaches it: stored, its screen would never open.
    expect(ranksKeptByLapse(journeyOf(start), NOW, all, 0, NOW).seal).toBeNull();
  });

  it('never goes down, whatever was stored and whenever the lapse was', async () => {
    const standing = (rank: ReturnType<typeof rankStanding>) =>
      rank.status === 'pending'
        ? [-1, 0]
        : [RANKS.findIndex(({ id }) => id === rank.current.id), rank.seal?.year ?? 0];
    await fc.assert(
      fc.property(
        journeyInput,
        rankIds,
        fc.nat({ max: 3 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (input, ranks, seal, position) => {
          const before = journeyFrom(input);
          const from = before.lapses.at(-1) ?? before.start;
          const at = Math.floor(from + (input.now - from) * position);
          const kept = ranksKeptByLapse(before, at, ranks, seal, input.now);
          const after = rankStanding(
            unwrap(logLapse(before, at, input.now)),
            withUnlocked(ranks, kept.ranks),
            input.now,
            Math.max(seal, kept.seal ?? 0),
          );
          expect(standing(after)).toEqual(standing(rankStanding(before, ranks, input.now, seal)));
        },
      ),
      { numRuns: 1000 },
    );
  });
});

describe('inSupportWindow', () => {
  it('lasts six hours after the lapse was logged', () => {
    expect(inSupportWindow(record(NOW), NOW)).toBe(true);
    expect(inSupportWindow(record(NOW), NOW + SUPPORT_WINDOW_MS - 1)).toBe(true);
    expect(inSupportWindow(record(NOW), NOW + SUPPORT_WINDOW_MS)).toBe(false);
  });

  it('counts from when it was logged, not from a backdated time', () => {
    expect(inSupportWindow(record(NOW, NOW - 2 * MS_PER_DAY), NOW + MS_PER_HOUR)).toBe(true);
  });

  it('continues when the clock is moved back a little, and ends when it is moved back far', () => {
    expect(inSupportWindow(record(NOW), NOW - MS_PER_HOUR)).toBe(true);
    expect(inSupportWindow(record(NOW), NOW - SUPPORT_WINDOW_MS)).toBe(false);
  });

  it('does not apply without a lapse, or to lapses stored before it existed', () => {
    expect(inSupportWindow(null, NOW)).toBe(false);
    expect(inSupportWindow(record(null), NOW)).toBe(false);
  });
});

describe('undoDeadline', () => {
  it('is the next local midnight', () => {
    const recordedAt = Date.UTC(2026, 2, 10, 9);
    expect(undoDeadline(recordedAt, UTC)).toBe(Date.UTC(2026, 2, 11));
    expect(undoDeadline(recordedAt, PARIS)).toBe(Date.UTC(2026, 2, 10, 23));
  });

  it('is never less than an hour after the lapse was logged', () => {
    expect(undoDeadline(Date.UTC(2026, 2, 10, 23, 30), UTC)).toBe(Date.UTC(2026, 2, 11, 0, 30));
    expect(undoDeadline(Date.UTC(2026, 2, 10, 22, 59), UTC)).toBe(Date.UTC(2026, 2, 11));
    expect(undoDeadline(Date.UTC(2026, 2, 10, 23, 59), UTC)).toBe(Date.UTC(2026, 2, 11, 0, 59));
  });

  it('follows the month and year boundaries', () => {
    expect(undoDeadline(Date.UTC(2026, 1, 28, 9), UTC)).toBe(Date.UTC(2026, 2, 1));
    expect(undoDeadline(Date.UTC(2026, 11, 31, 9), UTC)).toBe(Date.UTC(2027, 0, 1));
  });

  it('uses the local midnight of a night with a clock change', () => {
    // Paris moves from UTC+1 to UTC+2 at 02:00 on 29 March 2026; midnight is still at UTC+1.
    expect(undoDeadline(Date.UTC(2026, 2, 28, 12), PARIS)).toBe(Date.UTC(2026, 2, 28, 23));
    // Back to UTC+1 at 03:00 on 25 October 2026; the next midnight is at UTC+1.
    expect(undoDeadline(Date.UTC(2026, 9, 25, 12), PARIS)).toBe(Date.UTC(2026, 9, 25, 23));
  });

  it('keeps the minimum hour when the next midnight cannot be represented', () => {
    const recordedAt = Date.UTC(9999, 11, 31, 12);
    expect(undoDeadline(recordedAt, UTC)).toBe(recordedAt + MS_PER_HOUR);
  });
});

describe('undoOffer', () => {
  const recordedAt = Date.UTC(2026, 2, 10, 9);

  it('offers to undo the lapse just logged until the deadline', () => {
    expect(undoOffer(record(recordedAt), recordedAt, UTC)).toBe('just-logged');
    expect(undoOffer(record(recordedAt), Date.UTC(2026, 2, 11) - 1, UTC)).toBe('just-logged');
    expect(undoOffer(record(recordedAt), Date.UTC(2026, 2, 11), UTC)).toBeNull();
  });

  it('does not apply without a lapse, or to lapses stored before it existed', () => {
    expect(undoOffer(null, recordedAt, UTC)).toBeNull();
    expect(undoOffer(record(null), recordedAt, UTC)).toBeNull();
  });

  it('ends when the clock is moved back further than the window', () => {
    expect(undoOffer(record(recordedAt), recordedAt - MS_PER_HOUR, UTC)).toBe('just-logged');
    expect(undoOffer(record(recordedAt), recordedAt - MS_PER_DAY, UTC)).toBeNull();
  });

  // Until real time reaches it, home counts nothing and no other lapse can be logged.
  it('lasts, in its own way, as long as the lapse is still to come', () => {
    const ahead = record(recordedAt, recordedAt);
    expect(undoOffer(ahead, recordedAt - 30 * MS_PER_DAY, UTC)).toBe('still-to-come');
    expect(undoOffer(ahead, recordedAt - 1, UTC)).toBe('just-logged');
    expect(undoOffer(ahead, recordedAt + MS_PER_DAY, UTC)).toBeNull();
    expect(undoOffer(record(null, recordedAt), recordedAt - MS_PER_DAY, UTC)).toBe('still-to-come');
  });
});

describe('planToRestore', () => {
  const walk: Plan = { trigger: 'stress', action: { kind: 'preset', id: 'walk-ten-minutes' } };
  const phone: Plan = { trigger: 'urge', action: { kind: 'preset', id: 'phone-out-of-room' } };
  const change = { previous: DEFAULT_PLAN, next: walk, planId: 7 };
  const added = { previous: null, next: walk, planId: 7 };

  it('puts the previous plan back into the row the lapse wrote', () => {
    expect(planToRestore(change, [{ id: 7, plan: walk }])).toEqual({
      kind: 'write',
      id: 7,
      plan: DEFAULT_PLAN,
    });
  });

  it('removes the plan the lapse added while another plan remains', () => {
    expect(
      planToRestore(added, [
        { id: 3, plan: phone },
        { id: 7, plan: walk },
      ]),
    ).toEqual({ kind: 'remove', id: 7 });
  });

  it('keeps the plan the lapse added when it is the only one', () => {
    expect(planToRestore(added, [{ id: 7, plan: walk }])).toBeNull();
  });

  it('removes the row instead of listing the previous plan twice', () => {
    expect(
      planToRestore(change, [
        { id: 7, plan: walk },
        { id: 9, plan: DEFAULT_PLAN },
      ]),
    ).toEqual({ kind: 'remove', id: 7 });
  });

  it('keeps a plan edited since then', () => {
    expect(planToRestore(change, [{ id: 7, plan: { ...walk, trigger: 'boredom' } }])).toBeNull();
  });

  it('never touches another row, even one holding the same plan', () => {
    expect(planToRestore(change, [{ id: 8, plan: walk }])).toBeNull();
    expect(planToRestore({ ...change, planId: null }, [{ id: 7, plan: walk }])).toBeNull();
  });

  it('does nothing without a plan change or once the row is gone', () => {
    expect(planToRestore(null, [{ id: 7, plan: walk }])).toBeNull();
    expect(planToRestore(change, [])).toBeNull();
  });
});

describe('hasDetails', () => {
  it('is true once a place or a context is chosen', () => {
    expect(hasDetails(NO_DETAILS)).toBe(false);
    expect(hasDetails({ place: 'bedroom', context: [] })).toBe(true);
    expect(hasDetails({ place: null, context: ['stress'] })).toBe(true);
  });
});
