import type { Database, Executor } from '@/data/database';
import { attempt, type StorageError } from '@/data/storage-error';
import { countableLapses, restoreJourney, type Journey } from '@/domain/journey';
import { err, ok, type Result } from '@/domain/result';
import { MAX_TIMESTAMP } from '@/domain/time';

export type LoadJourneyError = StorageError | 'journey-corrupted';

export type JourneyRepository = {
  load(): Promise<Result<Journey | null, LoadJourneyError>>;
};

// A condition on the rows of `lapse`: those that the journey counts. What reads lapses beside the
// journey uses it too, so that nothing counts or offers to undo one that the journey leaves out.
export const COUNTED_LAPSE = `lapse.at BETWEEN (SELECT start_at FROM journey WHERE id = 1) AND ${MAX_TIMESTAMP}`;

type StoredJourney = { start: unknown; lapses: unknown[] } | null;

// A lapse that the dates rule out, such as one before the start, stays in its row, in the backup and
// in the export: only the journey goes without it, and `onLapseLeftOut` is told. A start that cannot
// be read leaves nothing to count from.
export function createJourneyRepository(
  db: Database,
  onLapseLeftOut?: () => void,
): JourneyRepository {
  return {
    async load() {
      const read = await attempt(async () => ok(await db.transaction(readJourney)));
      if (!read.ok) return read;
      if (read.value === null) return ok(null);
      const journey = countedJourney(read.value);
      if (journey === null) return err('journey-corrupted');
      if (journey.lapses.length < read.value.lapses.length) onLapseLeftOut?.();
      return ok(journey);
    },
  };
}

// The journey as the app counts it, inside a transaction, or null when there is none to count.
export async function readCountedJourney(tx: Executor): Promise<Journey | null> {
  const stored = await readJourney(tx);
  return stored === null ? null : countedJourney(stored);
}

function countedJourney({ start, lapses }: NonNullable<StoredJourney>): Journey | null {
  if (typeof start !== 'number') return null;
  const journey = restoreJourney(start, countableLapses(start, lapses));
  return journey.ok ? journey.value : null;
}

async function readJourney(tx: Executor): Promise<StoredJourney> {
  const journeys = await tx.all('SELECT start_at FROM journey WHERE id = 1');
  const journey = journeys[0];
  if (journey === undefined) return null;
  const lapses = await tx.all('SELECT at FROM lapse ORDER BY at, id');
  return { start: journey.start_at, lapses: lapses.map((lapse) => lapse.at) };
}

// Fails if a journey already exists, so that starting one never replaces the user's history.
export async function insertJourney(tx: Executor, journey: Journey): Promise<void> {
  await tx.run('INSERT INTO journey (id, start_at) VALUES (1, ?)', [journey.start]);
  await writeLapses(tx, journey);
}

async function writeLapses(tx: Executor, journey: Journey): Promise<void> {
  for (const lapse of journey.lapses) {
    await tx.run('INSERT INTO lapse (at) VALUES (?)', [lapse]);
  }
}
