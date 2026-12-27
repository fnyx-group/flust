// The drawing of a wave, for the home screen: a sheet of lines from edge to edge, each one a little
// further along the same curve.

// The size of the drawing. The coordinates are written as whole numbers, ten to a point on a screen
// 390 points wide.
export const WAVE_BOX = { width: 3900, height: 1550 } as const;

const FEWEST_LINES = 20;
const MOST_LINES = 50;
const DAYS_TO_MOST = 54;

// The sheet gets denser with a total of clean days, and stops at 54 of them. It is a texture, not a
// measure.
export function waveLines(totalCleanDays: number): number {
  const share = Math.min(1, Math.max(0, totalCleanDays) / DAYS_TO_MOST);
  return FEWEST_LINES + Math.round((MOST_LINES - FEWEST_LINES) * share);
}

// Every line in one path, which is one element to draw whatever their number. The lines start and
// end outside the box, so that the drawing can slide a little without showing an edge.
export function wavePath(lines: number): string {
  const y = (points: number) => Math.round(100 + points * 8.6);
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
