import { PETALS_BOX, petalsPath } from '@/ui/petals';
import { spacing } from '@/ui/theme';

// The flower fully open. Breathing turns and resizes this one drawing: moving each line apart from
// the others would mean drawing them all again on each frame.
const LOBES = 8;
const FLOWER_OUTER = 0.96;
export const FLOWER_PATH = petalsPath({
  lobes: LOBES,
  lines: 48,
  inner: 0.55,
  outer: FLOWER_OUTER,
  twist: (0.63 * 4.01) / LOBES,
  turn: 0.14,
});

// 0.87 points at its largest.
export const FLOWER_STROKE = (0.72 * PETALS_BOX) / 260;

// Closed, at the end of the exhale: its size in shares of the open one, and how far it turns back.
export const FLOWER_CLOSED = { scale: 0.79, turn: '-9deg' } as const;

const DISK = 120;
const DISK_GROWTH = 72;

// The disk at the center, clear of any line. It grows with the phase name, whose scale is capped,
// so that the name keeps inside it (test/breathing-fit.test.ts measures it).
export function diskSize(textScale: number): number {
  return DISK + DISK_GROWTH * Math.max(0, textScale - 1);
}

const LARGEST = 315;

// What the urge screen shows beside the flower without scrolling, at the default text size: the
// header, the line over the flower, a plan of three lines, the two quick buttons and the exits.
const AROUND = 430;

// The least of the petals that shows on each side of the disk, once they are closed.
const PETALS_LEFT = 21;

// Across the screen, up to the size of the boards, and lower on a low screen, so that breathing, the
// plan, the help and the exits show together. `height` is the one inside the padding of the screen.
export function flowerSize(windowWidth: number, height: number, disk: number): number {
  const widest = Math.min(LARGEST, windowWidth - 2 * spacing.screen);
  const least = Math.ceil((disk + 2 * PETALS_LEFT) / (FLOWER_CLOSED.scale * FLOWER_OUTER));
  return Math.min(widest, Math.max(least, Math.floor(height - AROUND)));
}
