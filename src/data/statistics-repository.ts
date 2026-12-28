import type { Database, Executor } from '@/data/database';
import { COUNTED_LAPSE } from '@/data/journey-repository';
import { arrayOf, parseJson } from '@/data/json-codec';
import { attempt, type StorageError } from '@/data/storage-error';
import { isPlaceId, isRiskMomentId, type RiskMomentId } from '@/domain/presets';
import { ok, type Result } from '@/domain/result';
import type { LapseFact, StatisticsFacts, UrgeFact } from '@/domain/statistics';
import { isTimestamp } from '@/domain/time';
import { isUrgeOutcome } from '@/domain/urge';

export type StatisticsStorageError = StorageError;

export type StatisticsRepository = {
  // What the statistics are computed from, read in one transaction. The journal is never read.
  read(): Promise<Result<StatisticsFacts, StatisticsStorageError>>;
};

export function createStatisticsRepository(db: Database): StatisticsRepository {
  return {
    read: () => attempt(async () => ok(await db.transaction(readFacts))),
  };
}

// A row whose time cannot be read is left out, and so is a lapse that the journey leaves out. A place
// or a risk moment this build does not know is dropped and the rest of the row kept, since it only
// adds to a count.
async function readFacts(tx: Executor): Promise<StatisticsFacts> {
  const lapses = await tx.all(
    `SELECT lapse.at, lapse_detail.place_id, lapse_detail.context
     FROM lapse LEFT JOIN lapse_detail ON lapse_detail.lapse_id = lapse.id
     WHERE ${COUNTED_LAPSE}
     ORDER BY lapse.at, lapse.id`,
  );
  const urges = await tx.all('SELECT started_at, outcome FROM urge_event ORDER BY started_at, id');
  const checkIns = await tx.all('SELECT context FROM check_in ORDER BY local_day');
  return {
    lapses: lapses.flatMap((row): LapseFact[] =>
      isTimestamp(row.at)
        ? [
            {
              at: row.at,
              place: isPlaceId(row.place_id) ? row.place_id : null,
              context: riskMoments(row.context),
            },
          ]
        : [],
    ),
    urges: urges.flatMap((row): UrgeFact[] =>
      isTimestamp(row.started_at)
        ? [{ startedAt: row.started_at, outcome: isUrgeOutcome(row.outcome) ? row.outcome : null }]
        : [],
    ),
    checkInContexts: checkIns.map((row) => riskMoments(row.context)),
  };
}

function riskMoments(stored: unknown): RiskMomentId[] {
  return [...new Set(arrayOf(parseJson(stored)).filter(isRiskMomentId))];
}
