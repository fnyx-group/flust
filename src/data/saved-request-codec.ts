import { isRecord, parseJson } from '@/data/json-codec';
import { FULL_REQUEST_MS, type SavedRequest, type Waiting } from '@/domain/filter-request';
import { isTimestamp } from '@/domain/time';

// A request that waits, with where the clocks stood when it was saved. `fields` is what the request
// is about, which `readFields` checks on the way back.
export type RequestCodec<T extends Waiting> = {
  encode(saved: SavedRequest<T>): string;
  decode(text: string | null): SavedRequest<T> | null;
};

export function createRequestCodec<Fields extends object>(
  fields: (request: Fields & Waiting) => Fields,
  readFields: (value: Record<string, unknown>) => Fields | null,
): RequestCodec<Fields & Waiting> {
  return {
    // The iOS clock counts fractions of a millisecond, which the time left is rounded up from: only
    // whole numbers read back.
    encode({ request, at }) {
      return JSON.stringify({
        ...fields(request),
        leftMs: Math.ceil(request.leftMs),
        wall: at.wall,
        elapsed: at.elapsed,
        boot: at.boot,
      });
    },
    // The value lives in the encrypted database and cannot be edited from outside, so damage is a
    // bug: it reads as no request, which leaves things as they are.
    decode(text) {
      const value = parseJson(text);
      if (!isRecord(value)) return null;
      const { leftMs, wall, elapsed, boot } = value;
      const about = readFields(value);
      if (about === null || !isCount(leftMs) || leftMs > FULL_REQUEST_MS) return null;
      if (!isTimestamp(wall) || !isCount(elapsed)) return null;
      if (boot !== null && !isCount(boot)) return null;
      return { request: { ...about, leftMs }, at: { wall, elapsed, boot } };
    },
  };
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}
