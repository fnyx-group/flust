import { WAVE_UNIT } from '@/ui/wave';

// Reads back the path that wavePath writes.

export type Dot = { x: number; y: number };

// The control points of each line, in points: three for each curve, after the start. S leaves out the
// first one, which mirrors the last one of the curve before.
export function linesOf(path: string): Dot[][] {
  return path
    .split('M')
    .slice(1)
    .map((line) => {
      const dots: Dot[] = [];
      for (const [, command, numbers = ''] of `M${line}`.matchAll(/([MCS])([^MCS]+)/g)) {
        const values = numbers
          .trim()
          .split(' ')
          .map((value) => Number(value) / WAVE_UNIT);
        const read = values.flatMap((x, index) =>
          index % 2 === 0 ? [{ x, y: values[index + 1] ?? NaN }] : [],
        );
        const [before, last] = dots.slice(-2);
        if (command === 'S' && before !== undefined && last !== undefined) {
          dots.push({ x: 2 * last.x - before.x, y: 2 * last.y - before.y });
        }
        dots.push(...read);
      }
      return dots;
    });
}

// Points along a line, from its curves.
export function along(line: Dot[], steps = 24): Dot[] {
  const dots: Dot[] = [];
  for (let curve = 0; curve + 3 < line.length; curve += 3) {
    const [a, b, c, d] = line.slice(curve, curve + 4) as [Dot, Dot, Dot, Dot];
    for (let step = 0; step <= steps; step += 1) {
      const u = step / steps;
      const v = 1 - u;
      const at = (key: keyof Dot) =>
        v ** 3 * a[key] + 3 * v * v * u * b[key] + 3 * v * u * u * c[key] + u ** 3 * d[key];
      dots.push({ x: at('x'), y: at('y') });
    }
  }
  return dots;
}
