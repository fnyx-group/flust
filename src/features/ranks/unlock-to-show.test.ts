import { SUPPORT_WINDOW_MS } from '@/domain/lapse';
import { MS_PER_DAY } from '@/domain/time';
import { RANKS, type RankId } from '@/domain/ranks';
import { sameUnlockToShow, unlockToShow, type UnlockToShow } from '@/features/ranks/unlock-to-show';
import { journeyOf } from '@test/arbitraries';

const START = Date.UTC(2026, 0, 1);
const REACHED = START + 3 * MS_PER_DAY;
const EVERY_RANK: RankId[] = RANKS.map((rank) => rank.id);

function highest(show: UnlockToShow | null): string | undefined {
  return show?.kind === 'rank' ? show.pending.unlock.highest.id : undefined;
}

describe('unlockToShow', () => {
  it('shows a rank as soon as it is reached when no lapse was logged', () => {
    expect(highest(unlockToShow(journeyOf(START), ['novice'], 0, null, REACHED))).toBe(
      'apprentice',
    );
  });

  it('holds it during the hours after a lapse, then shows it when they end', () => {
    const recordedAt = REACHED - 1000;
    const lapse = { id: 1, at: START + 1000, recordedAt };
    const journey = journeyOf(START - MS_PER_DAY, [START + 1000]);
    const ranks = ['novice' as const];

    expect(unlockToShow(journey, ranks, 0, lapse, recordedAt + SUPPORT_WINDOW_MS - 1)).toBeNull();
    expect(highest(unlockToShow(journey, ranks, 0, lapse, recordedAt + SUPPORT_WINDOW_MS))).toBe(
      'apprentice',
    );
  });

  it('does not hold anything for a lapse logged before the time of logging was stored', () => {
    const lapse = { id: 1, at: START + 1000, recordedAt: null };
    expect(unlockToShow(journeyOf(START), ['novice'], 0, lapse, REACHED)).not.toBeNull();
  });

  it('names the seal reached with Free soul on the rank screen', () => {
    const show = unlockToShow(journeyOf(START), [], 0, null, START + 800 * MS_PER_DAY);
    expect(show).toMatchObject({ kind: 'rank', seal: 2 });
    expect(highest(show)).toBe('free-soul');
  });

  it('shows a seal alone once Free soul is stored, and not again once announced', () => {
    const now = START + 1100 * MS_PER_DAY;
    expect(unlockToShow(journeyOf(START), EVERY_RANK, 2, null, now)).toEqual({
      kind: 'seal',
      pending: { year: 3, totalCleanDays: 1100 },
    });
    expect(unlockToShow(journeyOf(START), EVERY_RANK, 3, null, now)).toBeNull();
  });

  it('holds a seal during the hours after a lapse', () => {
    const now = START + 800 * MS_PER_DAY;
    const lapse = { id: 1, at: START + 1000, recordedAt: now - 1000 };
    const journey = journeyOf(START - MS_PER_DAY, [START + 1000]);
    expect(unlockToShow(journey, EVERY_RANK, 0, lapse, now)).toBeNull();
  });
});

describe('sameUnlockToShow', () => {
  const at = (days: number, ranks: RankId[], seal: number) =>
    unlockToShow(journeyOf(START), ranks, seal, null, START + days * MS_PER_DAY);

  it('compares what is shown, not the objects', () => {
    expect(sameUnlockToShow(at(3, [], 0), at(3, [], 0))).toBe(true);
    expect(sameUnlockToShow(at(3, [], 0), at(7, [], 0))).toBe(false);
    expect(sameUnlockToShow(at(800, [], 0), at(800, [], 2))).toBe(false);
    expect(sameUnlockToShow(at(800, EVERY_RANK, 0), at(800, EVERY_RANK, 0))).toBe(true);
    expect(sameUnlockToShow(at(800, EVERY_RANK, 0), at(1100, EVERY_RANK, 0))).toBe(false);
    expect(sameUnlockToShow(at(800, EVERY_RANK, 0), at(800, [], 0))).toBe(false);
    expect(sameUnlockToShow(null, at(3, [], 0))).toBe(false);
    expect(sameUnlockToShow(null, null)).toBe(true);
  });
});
