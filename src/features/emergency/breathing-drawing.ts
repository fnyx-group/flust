import { outline, rotated, startOf, turned } from '@/ui/petals';
import { spacing } from '@/ui/theme';

const LOBES = 8;
const LINES = 48;

// The flower is one petal, drawn again around the center.
const PETAL = outline(LOBES, 1);
export const PETAL_TURNS = Array.from(
  { length: LOBES },
  (_, lobe) => `rotate(${(lobe * 360) / LOBES})`,
);

// Its size from the center, in shares of the largest one that fits the box of the petals. The first
// line does not grow, and the last one goes from the closed size to the open one.
const INNER = 0.55;
export const FLOWER_CLOSED = 0.7575;
const FLOWER_OPEN = 0.96;

// The petal is two curves, from its tip to the hollow and from there to the next tip. Past this share
// of the first one, its lines have closed up: the fill alone shows them.
const APART = 0.85;
const FROM_TIP = startOf(PETAL, APART);
const TO_NEXT_TIP = PETAL.slice(3);

type Place = readonly [scale: number, angle: number];

// Where a line is, for a flower from 0, closed, to 1, open. `share` goes from 0, the first line, to 1,
// the last. As the flower opens, the lines grow apart, turn away from one another, and the whole
// flower turns a little.
function lineAt(share: number, open: number): Place {
  'worklet';
  const outer = FLOWER_CLOSED + (FLOWER_OPEN - FLOWER_CLOSED) * open;
  const twist = ((0.31 + 0.32 * open) * 4.01) / LOBES;
  const sway = 0.02 * Math.sin(4.5 * share);
  return [INNER + (outer - INNER) * share, (0.14 + sway) * open + (share - 0.5) * twist];
}

// The lines of one petal, for a flower from 0, closed, to 1, open. Nothing here knows the rhythm.
export function petalPath(open: number): string {
  'worklet';
  let path = '';
  for (let line = 0; line < LINES; line += 1) {
    const [scale, angle] = lineAt(line / (LINES - 1), open);
    path += turned(TO_NEXT_TIP, scale, angle) + turned(FROM_TIP, scale, angle);
  }
  return path;
}

// The shape under the lines starts and ends before a tip, where the lines lie on one another, so that
// the join of two petals does not show. It ends a little past the start of the next one.
const JOIN = 0.86;
const OVERLAP = 0.03;
const BEFORE_TIP = startOf([...TO_NEXT_TIP].reverse(), 1 - JOIN)
  .reverse()
  .map((point) => rotated(point, (-2 * Math.PI) / LOBES));
const OUTWARD = [
  ...BEFORE_TIP,
  ...PETAL.slice(1, 4),
  ...startOf(TO_NEXT_TIP, JOIN + OVERLAP).slice(1),
];
const INWARD = [...OUTWARD].reverse();
const START = OUTWARD.slice(0, 1);
const END = OUTWARD.slice(-1);
// Each end is a little bent, since the lines do not turn evenly.
const ALONG_END = [0.25, 0.5, 0.75];

// The shape that the lines of one petal cover, from the first one to the last.
export function petalShape(open: number): string {
  'worklet';
  const [inner, innerAngle] = lineAt(0, open);
  const [outer, outerAngle] = lineAt(1, open);
  let there = '';
  let back = '';
  for (const share of ALONG_END) {
    const [scale, angle] = lineAt(share, open);
    there = turned(END, scale, angle, 'L') + there;
    back += turned(START, scale, angle, 'L');
  }
  const outward = turned(OUTWARD, outer, outerAngle);
  return `${outward}${there}${turned(INWARD, inner, innerAngle, 'L')}${back}Z`;
}

// Across the petal: solid where the lines lie on one another, then clear at the tips, where they are
// apart and the ground shows between them, and solid again as they close up toward the hollow.
export const PETAL_SHADE = {
  from: { x: -66, y: -738 },
  to: { x: 213, y: -544 },
  stops: [
    { at: 0, opacity: 1 },
    { at: 0.15, opacity: 0.35 },
    { at: 0.41, opacity: 0.35 },
    { at: 0.62, opacity: 0.56 },
    { at: 0.79, opacity: 0.77 },
    { at: 1, opacity: 1 },
  ],
} as const;

// How much of that is filled over, from 0 to 1, as the lines of the whole petal close up.
export function petalCover(open: number): number {
  'worklet';
  return 1 - Math.min(1, Math.max(0, (open - 0.15) / 0.65));
}

const DISK = 120;
const DISK_GROWTH = 72;

// The disk at the center, clear of any line. It grows with the phase name, whose scale is capped,
// so that the name keeps inside it (test/breathing-fit.test.ts measures it).
export function diskSize(textScale: number): number {
  return DISK + DISK_GROWTH * Math.max(0, textScale - 1);
}

const LARGEST = 315;

// What the urge screen shows beside the flower without scrolling, at the default text size: the
// header, the line and the rhythm over the flower, a plan of three lines, the quick buttons and the
// exits.
const AROUND = 438;

// The least of the petals that shows on each side of the disk, once they are closed.
const PETALS_LEFT = 21;

// Across the screen, up to the size of the boards, and lower on a low screen, so that breathing, the
// plan, the help and the exits show together. `height` is the one inside the padding of the screen.
export function flowerSize(windowWidth: number, height: number, disk: number): number {
  const widest = Math.min(LARGEST, windowWidth - 2 * spacing.screen);
  const least = Math.ceil((disk + 2 * PETALS_LEFT) / FLOWER_CLOSED);
  return Math.min(widest, Math.max(least, Math.floor(height - AROUND)));
}
