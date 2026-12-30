import type { WaveShape, WaveShares } from '@/ui/wave';
import { edgeStops, veilPath, WAVE_WIDTH, type Height, type Size } from '@/ui/wave-path';

// The veils of "Surfer l'envie". The other waves are veils that go each their own way, and the highest
// edge is now one, now another. Here one veil makes the crest, a single swell that a ball rides, and
// the others slide and cross one another under it. Worklets, as in src/ui/wave.ts.

// The crest: a swell that is a little sharper at its top than in its hollow, as on water, and a slower
// one so that no two are alike. In points, and in radians a second.
const SWELL = { high: 44, length: 72, speed: -0.5, start: 1.2, sharp: 0.2 } as const;
const SIDE = { high: 6, length: 131, speed: 0.31 } as const;
// The furthest it goes over its middle and under it: where the sharper part adds up, and where it takes
// away.
const HIGHEST = SWELL.high * (1 + SWELL.sharp) + SIDE.high;
const LOWEST = SWELL.high * (1 - SWELL.sharp) + SIDE.high;

type RideEdge = {
  // How far under the middle of the crest, in points.
  readonly under: number;
  // How much of the crest it follows, from 0 to 1.
  readonly follows: number;
  // What it does on its own, as the swell above.
  readonly high: number;
  readonly length: number;
  readonly speed: number;
  readonly start: number;
};

const CREST: RideEdge = { under: 0, follows: 1, high: 0, length: 1, speed: 0, start: 0 };

// The upper and the lower edge of each veil, from the back to the front.
const RIDE_VEILS: readonly (readonly [RideEdge, RideEdge])[] = [
  [CREST, { under: 70, follows: 0.6, high: 16, length: 83, speed: 0.33, start: 0.4 }],
  [
    { under: 28, follows: 0.8, high: 17, length: 88, speed: 0.36, start: 1.7 },
    { under: 100, follows: 0.4, high: 16, length: 74, speed: 0.3, start: 2.9 },
  ],
  [
    { under: 50, follows: 0.6, high: 20, length: 69, speed: -0.4, start: 3.4 },
    { under: 114, follows: 0.3, high: 15, length: 61, speed: -0.35, start: 4.6 },
  ],
  [
    { under: 74, follows: 0.4, high: 20, length: 97, speed: 0.42, start: 5 },
    { under: 128, follows: 0.15, high: 14, length: 84, speed: 0.36, start: 6 },
  ],
];

// Where the middle of the crest is, for the veils to be around the middle of the drawing.
const CREST_AT = -58;

// The ball is this large, with a hair between it and the crest. The highest crest leaves a little more
// free under the top of the drawing. In points on screen.
export const BALL = 22;
const HAIR = 1;
const BALL_ROOM = 28;

export type RideSheet = {
  // In points on a screen WAVE_WIDTH points wide.
  readonly height: number;
  readonly scale: number;
  // How far under the middle of the drawing the shape has its own.
  readonly down: number;
  // From the middle of the ball to the crest.
  readonly ball: number;
};

// The largest a ride can be drawn in a size on screen without ever leaving it, with the room for the
// ball over it. `all` are the shapes it goes between.
export function rideSheetFor(size: Size, all: readonly WaveShares[]): RideSheet {
  const point = size.width / WAVE_WIDTH;
  const height = size.height / point;
  const top = Math.min(...all.map(({ swell, body }) => body * CREST_AT - swell * HIGHEST));
  const bottom = Math.max(
    ...all.flatMap(({ swell, body }) =>
      RIDE_VEILS.map(
        ([, { under, follows, high }]) =>
          body * (CREST_AT + under) + swell * (follows * LOWEST + high),
      ),
    ),
  );
  const scale = (height - BALL_ROOM / point) / (bottom - top);
  return {
    height,
    scale,
    down: height / 2 - scale * bottom,
    ball: (BALL / 2 + HAIR) / point,
  };
}

function crestOf({ time, swell }: WaveShape, x: number): Height {
  'worklet';
  const angle = x / SWELL.length + time * SWELL.speed + SWELL.start;
  const side = x / SIDE.length + time * SIDE.speed;
  return [
    -swell *
      (SWELL.high * (Math.cos(angle) + SWELL.sharp * Math.cos(2 * angle)) +
        SIDE.high * Math.cos(side)),
    swell *
      ((SWELL.high / SWELL.length) * (Math.sin(angle) + 2 * SWELL.sharp * Math.sin(2 * angle)) +
        (SIDE.high / SIDE.length) * Math.sin(side)),
  ];
}

function edgeAt(
  { under, follows, high, length, speed, start }: RideEdge,
  x: number,
  shape: WaveShape,
  [crest, crestSlope]: Height,
  { scale, down }: RideSheet,
): Height {
  'worklet';
  const { time, swell, body } = shape;
  const angle = x / length + time * speed + start;
  return [
    down + scale * (body * (CREST_AT + under) + follows * crest + swell * high * Math.sin(angle)),
    scale * (follows * crestSlope + ((swell * high) / length) * Math.cos(angle)),
  ];
}

// One closed path for each veil, from the back to the front.
export function ridePaths(sheet: RideSheet, shape: WaveShape): readonly string[] {
  'worklet';
  const crests = edgeStops.map((x) => crestOf(shape, x));
  return RIDE_VEILS.map(([upper, lower]) =>
    veilPath(
      edgeStops.map((x, stop) => {
        const crest = crests[stop] ?? [0, 0];
        return [edgeAt(upper, x, shape, crest, sheet), edgeAt(lower, x, shape, crest, sheet)];
      }),
      sheet.height,
    ),
  );
}

// Where the middle of a ball on the crest is, at a distance from the left, down from the middle of the
// drawing. Higher over a slope, which would otherwise cut into the ball.
export function ballAt(sheet: RideSheet, shape: WaveShape, x: number): number {
  'worklet';
  const [y, slope] = edgeAt(CREST, x, shape, crestOf(shape, x), sheet);
  return y - sheet.ball * Math.hypot(1, slope);
}
