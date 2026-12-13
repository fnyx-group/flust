import type { TFunction } from 'i18next';

import type { BackupSnapshot } from '@/data/backup-repository';
import type { SqlValue } from '@/data/database';
import { arrayOf, decodeAction, decodePlan, decodeText, parseJson } from '@/data/json-codec';
import { isUrgeLevel } from '@/domain/check-in';
import { isoDay, isoLocalTime, type UtcOffsetAt } from '@/domain/local-time';
import { isPlaceId, isPlanTrigger, isReasonId, isRiskMomentId } from '@/domain/presets';
import { isRankId } from '@/domain/ranks';
import { isTimestamp } from '@/domain/time';
import { isUrgeOutcome } from '@/domain/urge';
import {
  placeLabel,
  planSentence,
  reasonLabel,
  riskMomentLabel,
} from '@/features/shared/preset-labels';

export const EXPORT_FORMAT = 1;

// The columns of each table the export reads, and those it leaves out because they only link or
// order rows. A test fails when a migration adds a column to neither, so that each new column gets
// a decision (docs/decisions/0055-readable-export.md).
export const EXPORT_COLUMNS = {
  journey: { read: ['start_at'], left: ['id'] },
  lapse: { read: ['at', 'recorded_at'], left: ['id'] },
  lapse_detail: {
    read: ['place_id', 'context', 'previous_plan', 'new_plan'],
    left: ['lapse_id', 'plan_id'],
  },
  urge_event: { read: ['started_at', 'ended_at', 'outcome'], left: ['id'] },
  check_in: {
    read: ['local_day', 'recorded_at', 'updated_at', 'mood', 'urge_level', 'context', 'note'],
    left: ['id'],
  },
  journal_note: {
    read: ['local_day', 'created_at', 'utc_offset', 'updated_at', 'title', 'body'],
    left: ['id'],
  },
  unlocked_rank: { read: ['rank_id'], left: [] },
  reason: { read: ['preset_id', 'custom_text'], left: ['id', 'position'] },
  risk_moment: { read: ['preset_id'], left: ['position'] },
  plan: {
    read: ['trigger_id', 'action_preset_id', 'action_custom_text'],
    left: ['id', 'position'],
  },
} as const;

// What the export holds: the data of a backup, as a person reads it. Instants are local times with
// their offset, days are dates, and the choices flust offers are written out in the app's language.
// The person's own words are kept exactly as written. A value flust cannot read is kept as stored,
// so that nothing goes missing.
export type ExportDocument = {
  readonly app: 'flust';
  readonly format: typeof EXPORT_FORMAT;
  readonly exportedAt: string;
  readonly language: string;
  readonly journey: { readonly startedAt: string | null } | null;
  readonly lapses: readonly {
    readonly at: string | null;
    readonly recordedAt: string | null;
    readonly place: string | null;
    readonly context: readonly string[];
    readonly planBefore: string | null;
    readonly planAfter: string | null;
  }[];
  readonly urges: readonly {
    readonly startedAt: string | null;
    readonly endedAt: string | null;
    readonly outcome: string | null;
  }[];
  readonly checkIns: readonly {
    readonly day: string | null;
    readonly recordedAt: string | null;
    readonly updatedAt: string | null;
    readonly mood: string | null;
    readonly urge: string | null;
    readonly context: readonly string[];
    readonly note: string | null;
  }[];
  readonly journal: readonly {
    readonly day: string | null;
    readonly createdAt: string | null;
    readonly updatedAt: string | null;
    readonly title: string | null;
    readonly body: string | null;
  }[];
  readonly ranks: readonly string[];
  readonly reasons: readonly string[];
  readonly riskMoments: readonly string[];
  readonly plans: readonly string[];
};

export type ExportDeps = {
  readonly t: TFunction;
  readonly language: string;
  // The offset of the phone's zone at an instant: the times flust stores without their offset are
  // written in it.
  readonly offsetAt: UtcOffsetAt;
};

type Row = Readonly<Record<string, SqlValue>>;

// A column a row may lack, when its value was not stored.
type Value = SqlValue | undefined;

export function buildExport(snapshot: BackupSnapshot, deps: ExportDeps): ExportDocument {
  const { t, offsetAt } = deps;
  const rows = (table: keyof typeof EXPORT_COLUMNS): readonly Row[] => snapshot.tables[table] ?? [];
  // A number that is no instant flust writes is kept as stored.
  const time = (value: Value): string | null =>
    isTimestamp(value) ? isoLocalTime(value, offsetAt(value)) : text(value);

  const details = new Map(rows('lapse_detail').map((row) => [row.lapse_id, row]));
  const journey = rows('journey')[0];

  return {
    app: 'flust',
    format: EXPORT_FORMAT,
    exportedAt: isoLocalTime(snapshot.createdAt, offsetAt(snapshot.createdAt)),
    language: deps.language,
    journey: journey === undefined ? null : { startedAt: time(journey.start_at) },
    lapses: sorted(rows('lapse'), 'at').map((lapse) => {
      const detail = details.get(lapse.id);
      return {
        at: time(lapse.at),
        recordedAt: time(lapse.recorded_at),
        place:
          detail === undefined
            ? null
            : choice(detail.place_id, isPlaceId, (id) => placeLabel(t, id)),
        context: detail === undefined ? [] : moments(t, detail.context),
        planBefore: detail === undefined ? null : plan(t, detail.previous_plan),
        planAfter: detail === undefined ? null : plan(t, detail.new_plan),
      };
    }),
    urges: sorted(rows('urge_event'), 'started_at').map((urge) => ({
      startedAt: time(urge.started_at),
      endedAt: time(urge.ended_at),
      outcome: choice(urge.outcome, isUrgeOutcome, (id) => t(`export.outcomes.${id}`)),
    })),
    checkIns: sorted(rows('check_in'), 'local_day').map((checkIn) => ({
      day: day(checkIn.local_day),
      recordedAt: time(checkIn.recorded_at),
      updatedAt: time(checkIn.updated_at),
      mood: mood(t, checkIn.mood),
      urge: choice(checkIn.urge_level, isUrgeLevel, (id) => t(`checkIn.urgeLevels.${id}`)),
      context: moments(t, checkIn.context),
      note: text(checkIn.note),
    })),
    journal: sorted(rows('journal_note'), 'created_at').map((note) => ({
      day: day(note.local_day),
      // A note keeps the offset it was written at, so it reads as the time on the phone then.
      createdAt:
        isTimestamp(note.created_at) && isUtcOffset(note.utc_offset)
          ? isoLocalTime(note.created_at, note.utc_offset)
          : time(note.created_at),
      updatedAt: time(note.updated_at),
      title: text(note.title),
      body: text(note.body),
    })),
    ranks: rows('unlocked_rank').flatMap((rank) =>
      present(choice(rank.rank_id, isRankId, (id) => t(`ranks.names.${id}`))),
    ),
    reasons: sorted(rows('reason'), 'position').flatMap((reason) =>
      present(
        reason.preset_id === null || reason.preset_id === undefined
          ? text(reason.custom_text)
          : choice(reason.preset_id, isReasonId, (id) => reasonLabel(t, id)),
      ),
    ),
    riskMoments: sorted(rows('risk_moment'), 'position').flatMap((moment) =>
      present(choice(moment.preset_id, isRiskMomentId, (id) => riskMomentLabel(t, id))),
    ),
    plans: sorted(rows('plan'), 'position').flatMap((row) => present(storedPlan(t, row))),
  };
}

// The export as indented UTF-8 JSON, so that it reads in any text editor.
export function encodeExport(document: ExportDocument): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`);
}

// In the order of the column, then of the rows as written.
function sorted(rows: readonly Row[], column: string): Row[] {
  return [...rows].sort((a, b) => {
    const x = a[column];
    const y = b[column];
    return typeof x === 'number' && typeof y === 'number' ? x - y : 0;
  });
}

function text(value: Value): string | null {
  return value === null || value === undefined ? null : String(value);
}

// The days a JavaScript Date can hold, either side of 1970.
const MAX_DAY = 100_000_000;

function day(value: Value): string | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && Math.abs(value) <= MAX_DAY
    ? isoDay(value)
    : text(value);
}

// The offsets a note may hold, in minutes east of UTC, as the schema checks them.
function isUtcOffset(value: Value): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) <= 1080;
}

function present(value: Value): string[] {
  const written = text(value);
  return written === null ? [] : [written];
}

// The label of a choice flust offers, or the stored value when flust does not know it.
function choice<T extends string>(
  value: Value,
  known: (value: unknown) => value is T,
  label: (id: T) => string,
): string | null {
  return known(value) ? label(value) : text(value);
}

function mood(t: TFunction, value: Value): string | null {
  return typeof value === 'number' ? t('checkIn.moodValue', { value }) : text(value);
}

// Risk moments stored as a JSON list, written out one by one.
// A list holding anything but text is kept whole, as stored.
function moments(t: TFunction, value: Value): string[] {
  const parsed = parseJson(value);
  if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
    return present(value);
  }
  return arrayOf(parsed).map((id) => (isRiskMomentId(id) ? riskMomentLabel(t, id) : String(id)));
}

// A plan stored as JSON, written as its sentence.
function plan(t: TFunction, value: Value): string | null {
  if (value === null || value === undefined) return null;
  const decoded = decodePlan(parseJson(value));
  return decoded === null ? text(value) : planSentence(t, decoded);
}

function storedPlan(t: TFunction, row: Row): string | null {
  const trigger = row.trigger_id;
  const action =
    row.action_preset_id === null || row.action_preset_id === undefined
      ? decodeAction({ kind: 'custom', text: decodeText(row.action_custom_text) })
      : decodeAction({ kind: 'preset', id: row.action_preset_id });
  if (isPlanTrigger(trigger) && action !== null) return planSentence(t, { trigger, action });
  const parts = [trigger, row.action_preset_id ?? row.action_custom_text].flatMap(present);
  return parts.length === 0 ? null : parts.join(', ');
}
