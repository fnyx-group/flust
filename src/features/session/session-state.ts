import { withCheckIn, type CheckIn } from '@/domain/check-in';
import type { Journey } from '@/domain/journey';
import { ranksKeptByLapse, type LapseRecord } from '@/domain/lapse';
import { withUnlocked, type RankId } from '@/domain/ranks';
import type { SessionData } from '@/features/session/load-session';

export type SessionState = { status: 'loading' } | { status: 'ready'; data: SessionData };

type UpdateState = (change: (previous: SessionState) => SessionState) => void;

// Every change applies to the state as it is when React runs it, never to the data of the last
// render: two changes made before a render, such as a check-in then a lapse, both land.
export function sessionSetters(setState: UpdateState) {
  return {
    setJourney: (journey: Journey) => setState((previous) => update(previous, () => ({ journey }))),
    // A lapse just logged keeps the ranks it would take away, as storage did with it.
    setLapses: (journey: Journey, latestLapse: LapseRecord | null) =>
      setState((previous) =>
        update(previous, (data) => ({ journey, latestLapse, ...keptRanks(data, latestLapse) })),
      ),
    setCheckIn: (checkIn: CheckIn) =>
      setState((previous) =>
        update(previous, (ready) => ({ checkIns: withCheckIn(ready.checkIns, checkIn) })),
      ),
    dismissLowMood: (day: number) =>
      setState((previous) => update(previous, () => ({ lowMoodDismissedDay: day }))),
    addUnlocked: (ids: readonly RankId[]) =>
      setState((previous) =>
        update(previous, (data) => ({ unlockedRanks: withUnlocked(data.unlockedRanks, ids) })),
      ),
    addSeal: (year: number) =>
      setState((previous) =>
        update(previous, (data) => ({ announcedSeal: Math.max(data.announcedSeal, year) })),
      ),
  };
}

// After an undo, `latestLapse` is an earlier one, which the journey already held: it keeps nothing.
function keptRanks(
  { journey, unlockedRanks, announcedSeal }: SessionData,
  latestLapse: LapseRecord | null,
): Pick<SessionData, 'unlockedRanks' | 'announcedSeal'> {
  if (journey === null || latestLapse === null || latestLapse.recordedAt === null) {
    return { unlockedRanks, announcedSeal };
  }
  const { at, recordedAt } = latestLapse;
  const kept = ranksKeptByLapse(journey, at, unlockedRanks, announcedSeal, recordedAt);
  return {
    unlockedRanks: withUnlocked(unlockedRanks, kept.ranks),
    announcedSeal: Math.max(announcedSeal, kept.seal ?? 0),
  };
}

function update(
  state: SessionState,
  change: (data: SessionData) => Partial<SessionData>,
): SessionState {
  if (state.status !== 'ready') return state;
  return { status: 'ready', data: { ...state.data, ...change(state.data) } };
}
