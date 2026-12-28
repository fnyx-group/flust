import { lastInsertId, type Database, type Executor } from '@/data/database';
import { COUNTED_LAPSE, readCountedJourney } from '@/data/journey-repository';
import { decodePlan, parseJson } from '@/data/json-codec';
import {
  deletePlan,
  readFirstPlan,
  readPlanEntries,
  updatePlan,
  writeFirstPlan,
} from '@/data/profile-repository';
import {
  readAnnouncedSeal,
  readUnlockedRanks,
  writeAnnouncedSeal,
  writeUnlockedRanks,
} from '@/data/rank-repository';
import { attempt, type StorageError } from '@/data/storage-error';
import {
  hasDetails,
  planToRestore,
  ranksKeptByLapse,
  type LapseDetails,
  type LapseRecord,
  type PlanChange,
} from '@/domain/lapse';
import { samePlan, type Plan } from '@/domain/onboarding';
import { err, ok, type Result } from '@/domain/result';
import { isTimestamp, type Timestamp } from '@/domain/time';

export type LapseStorageError = StorageError;
export type UndoLapseError = LapseStorageError | 'lapse-not-found';

export type NewLapse = {
  readonly at: Timestamp;
  readonly recordedAt: Timestamp;
  // Null when no question has an answer: nothing but the lapse is stored.
  readonly details: LapseDetails | null;
  // The plan chosen on the lapse screen, or null when it was left as it was. The plan it replaces
  // is read from storage, never taken from the screen.
  readonly plan: Plan | null;
};

export type LapseRepository = {
  record(lapse: NewLapse): Promise<Result<LapseRecord, LapseStorageError>>;
  undo(id: number): Promise<Result<void, UndoLapseError>>;
  latest(): Promise<Result<LapseRecord | null, LapseStorageError>>;
};

// Lapses are written and removed one row at a time, by id: rewriting them all would give them
// new ids and lose the details that point at them.
export function createLapseRepository(db: Database): LapseRepository {
  return {
    record: (lapse) =>
      attempt(async () => ok(await db.transaction((tx) => insertLapse(tx, lapse)))),

    // One transaction: the plan the lapse changed comes back, or the plan it added goes, then its
    // detail and the lapse go.
    undo: (id) =>
      attempt(async () => {
        const found = await db.transaction((tx) => deleteLapse(tx, id));
        return found ? ok(undefined) : err('lapse-not-found');
      }),

    // The last lapse logged, by insertion order rather than by time, since a backdated lapse
    // logged now is the one an undo is about.
    latest: () =>
      attempt(async () => {
        const rows = await db.all(
          `SELECT id, at, recorded_at FROM lapse WHERE ${COUNTED_LAPSE} ORDER BY id DESC LIMIT 1`,
        );
        const row = rows[0];
        if (row === undefined) return ok(null);
        const { id, at, recorded_at: recordedAt } = row;
        if (typeof id !== 'number' || !isTimestamp(at)) return ok(null);
        return ok({ id, at, recordedAt: isTimestamp(recordedAt) ? recordedAt : null });
      }),
  };
}

async function insertLapse(tx: Executor, lapse: NewLapse): Promise<LapseRecord> {
  await keepRanks(tx, lapse);
  await tx.run('INSERT INTO lapse (at, recorded_at) VALUES (?, ?)', [lapse.at, lapse.recordedAt]);
  const id = await lastInsertId(tx);
  const details = lapse.details !== null && hasDetails(lapse.details) ? lapse.details : null;
  const planChange = await changePlan(tx, lapse.plan);
  if (details !== null || planChange !== null) {
    await tx.run(
      `INSERT INTO lapse_detail (lapse_id, place_id, context, previous_plan, new_plan, plan_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        details?.place ?? null,
        JSON.stringify(details?.context ?? []),
        planChange?.previous ? JSON.stringify(planChange.previous) : null,
        planChange === null ? null : JSON.stringify(planChange.next),
        planChange?.planId ?? null,
      ],
    );
  }
  return { id, at: lapse.at, recordedAt: lapse.recordedAt };
}

// In the same transaction as the lapse, so that no crash comes between: a rank once shown never goes
// down, even one whose screen has not opened yet.
async function keepRanks(tx: Executor, { at, recordedAt }: NewLapse): Promise<void> {
  const journey = await readCountedJourney(tx);
  if (journey === null) return;
  const { ranks, seal } = ranksKeptByLapse(
    journey,
    at,
    await readUnlockedRanks(tx),
    await readAnnouncedSeal(tx),
    recordedAt,
  );
  await writeUnlockedRanks(tx, ranks);
  if (seal !== null) await writeAnnouncedSeal(tx, seal);
}

// Read in the same transaction as the write, so the previous plan kept for an undo is the one
// that was really stored, whatever the screen managed to load.
async function changePlan(tx: Executor, next: Plan | null): Promise<PlanChange | null> {
  if (next === null) return null;
  const previous = (await readFirstPlan(tx))?.plan ?? null;
  if (previous !== null && samePlan(previous, next)) return null;
  const planId = await writeFirstPlan(tx, next);
  return { previous, next, planId };
}

async function deleteLapse(tx: Executor, id: number): Promise<boolean> {
  const lapses = await tx.all('SELECT id FROM lapse WHERE id = ?', [id]);
  if (lapses.length === 0) return false;
  const change = await readPlanChange(tx, id);
  const restore = planToRestore(change, await readPlanEntries(tx));
  if (restore?.kind === 'write') await updatePlan(tx, restore.id, restore.plan);
  if (restore?.kind === 'remove') await deletePlan(tx, restore.id);
  await tx.run('DELETE FROM lapse_detail WHERE lapse_id = ?', [id]);
  await tx.run('DELETE FROM lapse WHERE id = ?', [id]);
  return true;
}

async function readPlanChange(tx: Executor, id: number): Promise<PlanChange | null> {
  const rows = await tx.all(
    'SELECT previous_plan, new_plan, plan_id FROM lapse_detail WHERE lapse_id = ?',
    [id],
  );
  const row = rows[0];
  if (row === undefined) return null;
  const next = decodePlan(parseJson(row.new_plan));
  if (next === null) return null;
  const planId = typeof row.plan_id === 'number' ? row.plan_id : null;
  if (row.previous_plan === null) return { previous: null, next, planId };
  const previous = decodePlan(parseJson(row.previous_plan));
  return previous === null ? null : { previous, next, planId };
}
