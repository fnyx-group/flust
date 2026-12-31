import type { WavePlace, WaveShares } from '@/ui/wave';
import { edgeStops, WAVE_WIDTH, type Height } from '@/ui/wave-path';

// The waves over the short texts (docs/decisions/0076-short-texts.md): the veils of home, bent in a way
// that goes with each text. Worklets, as in src/ui/wave.ts.

// Calming down from one side to the other, pinched in the middle and whole again, going up then down,
// and low from side to side.
export type ReadWaveName = 'calms' | 'opens' | 'passes' | 'level';

type Bend = {
  // Its shares where the share of the bend is 0, then 1.
  readonly from: WaveShares;
  readonly to: WaveShares;
  readonly length: number;
};

// Where a wave is the lowest, its veils stay wide enough not to look like lines.
const BENDS: Readonly<Record<ReadWaveName, Bend>> = {
  calms: { from: { swell: 1.05, body: 1.2 }, to: { swell: 0.43, body: 0.35 }, length: 1 },
  opens: { from: { swell: 0.14, body: 0.24 }, to: { swell: 1, body: 1 }, length: 1 },
  passes: { from: { swell: 0.18, body: 0.38 }, to: { swell: 1.05, body: 1 }, length: 1 },
  level: { from: { swell: 0.34, body: 0.5 }, to: { swell: 0.34, body: 0.5 }, length: 0.72 },
};

// All that the four go between: with the same sheet, a low wave is drawn low.
export const READ_SHARES: readonly WaveShares[] = Object.values(BENDS).flatMap(({ from, to }) => [
  from,
  to,
]);

const MIDDLE = WAVE_WIDTH / 2;
const CALMS = { at: 205, over: 80 } as const;
const PINCH = 62;
const HILL = 160;

// The hill goes up, stays a moment, goes down slowly and leaves the wave low for a while, in shares of
// this many seconds.
const HILL_SECONDS = 16;
const UP = 0.4;
const STAYS = 0.08;
const DOWN = 0.45;

function hillAt(moved: number): number {
  'worklet';
  const gone = (moved % HILL_SECONDS) / HILL_SECONDS;
  if (gone < UP) return (1 - Math.cos((Math.PI * gone) / UP)) / 2;
  const down = Math.min(1, Math.max(0, (gone - UP - STAYS) / DOWN));
  return (1 + Math.cos(Math.PI * down)) / 2;
}

// The share of the bend at one place, from 0 to 1, and how much it changes in a point to the right.
function bendAt(name: ReadWaveName, x: number, hill: number): Height {
  'worklet';
  if (name === 'level') return [0, 0];
  if (name === 'calms') {
    const side = Math.tanh((x - CALMS.at) / CALMS.over);
    return [(1 + side) / 2, (1 - side * side) / (2 * CALMS.over)];
  }
  const wide = name === 'opens' ? PINCH : HILL;
  const from = (x - MIDDLE) / wide;
  const bell = Math.exp(-from * from);
  const slope = (-2 * from * bell) / wide;
  return name === 'opens' ? [1 - bell, -slope] : [hill * bell, hill * slope];
}

// Where the veils of the first picture lie well apart.
const STARTS = 3;

// With Reduce Motion on, at this many seconds, where the hill is at its highest.
export const READ_WAVE_STILL_AT = 7;

// The shape at each of the stops.
export function readWave(name: ReadWaveName, moved: number): readonly WavePlace[] {
  'worklet';
  const { from, to, length } = BENDS[name];
  const hill = hillAt(moved);
  const swells = to.swell - from.swell;
  const widens = to.body - from.body;
  return edgeStops.map((x) => {
    const [share, slope] = bendAt(name, x, hill);
    return {
      time: STARTS + moved,
      swell: from.swell + swells * share,
      body: from.body + widens * share,
      swellSlope: swells * slope,
      bodySlope: widens * slope,
      length,
    };
  });
}
