import {
  FIRST_SEAL_YEAR,
  sealYear,
  unlockFromIds,
  type Rank,
  type RankId,
  type RankUnlock,
} from '@/domain/ranks';

export type UnlockParams = { ranks?: string; days: string; seal?: string };

// A rank, named with the yearly seal reached at the same time if any, or a seal alone, which
// shows the Ocean emblem.
export type UnlockScreenData =
  | {
      readonly kind: 'rank';
      readonly unlock: RankUnlock;
      readonly seal: number | null;
      readonly totalCleanDays: number;
    }
  | {
      readonly kind: 'seal';
      readonly rank: Rank;
      readonly seal: number;
      readonly totalCleanDays: number;
    };

export function toUnlockParams(
  ids: readonly RankId[],
  totalCleanDays: number,
  seal: number | null = null,
): UnlockParams {
  const params = { ranks: ids.join(','), days: String(totalCleanDays) };
  return seal === null ? params : { ...params, seal: String(seal) };
}

export function toSealParams(year: number, totalCleanDays: number): UnlockParams {
  return { seal: String(year), days: String(totalCleanDays) };
}

type RawParams = {
  ranks?: string | string[];
  days?: string | string[];
  seal?: string | string[];
};

// Route parameters can come from a deep link, so anything malformed is refused. A seal goes with
// Ocean only, and with a total that reaches it.
export function fromUnlockParams(params: RawParams): UnlockScreenData | null {
  if (typeof params.days !== 'string' || !/^\d+$/.test(params.days)) return null;
  const totalCleanDays = Number(params.days);
  const seal = parseSeal(params.seal);
  if (seal === undefined || (seal !== null && seal > sealYear(totalCleanDays))) return null;
  if (params.ranks === undefined) {
    const freeSoul = unlockFromIds(['free-soul'])?.highest;
    return seal === null || freeSoul === undefined
      ? null
      : { kind: 'seal', rank: freeSoul, seal, totalCleanDays };
  }
  if (typeof params.ranks !== 'string') return null;
  const unlock = unlockFromIds(params.ranks.split(','));
  if (unlock === null) return null;
  if (seal !== null && unlock.highest.id !== 'free-soul') return null;
  return { kind: 'rank', unlock, seal, totalCleanDays };
}

// A seal alone has its own colors, which its route needs before the screen shows.
export function isSealScreen(params: object | undefined): boolean {
  return fromUnlockParams(params ?? {})?.kind === 'seal';
}

// Null when there is none, undefined when it cannot be read.
function parseSeal(value: string | string[] | undefined): number | null | undefined {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^\d{1,4}$/.test(value)) return undefined;
  const year = Number(value);
  return year >= FIRST_SEAL_YEAR ? year : undefined;
}
