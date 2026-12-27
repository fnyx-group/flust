// The drawing of a wave, for the home screen: a sheet of lines from edge to edge, each one a little
// further along the same curve.

// The width of the screen in the drawing. The coordinates are written as whole numbers, ten to a
// point on a screen 390 points wide.
export const WAVE_WIDTH = 3900;

// How far the lines go past the left edge of the screen, and past the right one.
export const WAVE_MARGIN = { left: 140, right: 210 } as const;

// The height the curve is designed for.
const HEIGHT = 1550;

const FEWEST_LINES = 20;
const MOST_LINES = 50;
const RANKS_TO_MOST = 6;

// Lines closer than this melt into a flat shape: a low wave has fewer of them.
const POINTS_PER_LINE = 3;

// The sheet gets denser with each of the first six ranks. A rank is never lost, so a lapse never
// thins it out. It is a texture, not a measure: the numbers around it say the days. `height` is the
// one it has on screen, in points.
export function waveLines(unlockedRanks: number, height: number): number {
  const share = Math.min(1, unlockedRanks / RANKS_TO_MOST);
  const lines = FEWEST_LINES + Math.round((MOST_LINES - FEWEST_LINES) * share);
  return Math.min(lines, Math.max(FEWEST_LINES, Math.round(height / POINTS_PER_LINE)));
}

// Every line in one path, which is one element to draw whatever their number. A lower wave is
// flatter, with lines as thick. The lines start and end outside the screen, so that the drawing can
// slide a little without showing an edge.
export function wavePath(lines: number, height: number): string {
  const y = (points: number) => Math.round(((100 + points * 8.6) * height) / HEIGHT);
  let path = '';
  for (let line = 0; line < lines; line += 1) {
    const share = lines === 1 ? 0 : line / (lines - 1);
    const sin = Math.sin(1.6 * share);
    const cos = Math.cos(1.6 * share);
    path +=
      `M-140 ${y(87 + 35 * share + 11 * sin)}` +
      `C${Math.round(510 + 230 * sin)} ${y(59 - 110 * share + 31 * cos)}` +
      ` 1310 ${y(183 - 155 * share + 19 * Math.sin(0.8 * share))}` +
      ` 1910 ${y(72 + 23 * share + 14 * Math.sin(2.6 * share))}` +
      // S continues the curve without a corner.
      `S3090 ${y(6 + 144 * share + 23 * cos)} 4110 ${y(72 - 43 * share + 22 * sin)}`;
  }
  return path;
}
