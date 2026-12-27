import { PETALS_BOX, petalsPath } from '@/ui/petals';
import { spacing } from '@/ui/theme';

// The flower fully open. Breathing turns and resizes this one drawing: moving each line apart from
// the others would mean drawing them all again on each frame.
const LOBES = 8;
export const FLOWER_PATH = petalsPath({
  lobes: LOBES,
  lines: 48,
  inner: 0.55,
  outer: 0.96,
  twist: (0.63 * 4.01) / LOBES,
  turn: 0.14,
});

// 0.87 points at its largest.
export const FLOWER_STROKE = (0.72 * PETALS_BOX) / 260;

// Closed, at the end of the exhale: its size in shares of the open one, and how far it turns back.
export const FLOWER_CLOSED = { scale: 0.79, turn: '-9deg' } as const;

const LARGEST = 315;

// Across the screen, less its padding, up to the size of the boards.
export function flowerSize(windowWidth: number): number {
  return Math.min(LARGEST, windowWidth - 2 * spacing.screen);
}

const DISK = 120;
const DISK_GROWTH = 72;

// The disk at the center, clear of any line. It grows with the phase name, whose scale is capped,
// so that the name keeps inside it (test/breathing-fit.test.ts measures it).
export function diskSize(textScale: number): number {
  return DISK + DISK_GROWTH * Math.max(0, textScale - 1);
}
