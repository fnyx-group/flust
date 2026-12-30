import { WAVE_UNIT, WAVE_WIDTH } from '@/ui/wave-path';

// Reads back the paths that wavePaths writes.

export type Dot = { readonly x: number; readonly y: number };

// The dots of an edge go from the left to the right, or from the right to the left as it is drawn.
export type DrawnVeil = { readonly upper: readonly Dot[]; readonly lower: readonly Dot[] };

function cubic(a: number, b: number, c: number, d: number, u: number): number {
  const v = 1 - u;
  return v ** 3 * a + 3 * v * v * u * b + 3 * v * u * u * c + u ** 3 * d;
}

// Points along an edge, from its curves. S leaves out the first control point of a curve, which mirrors
// the last one of the curve before.
function along(edge: string, steps: number): Dot[] {
  const numbers = (edge.match(/-?\d+/g) ?? []).map((value) => Number(value) / WAVE_UNIT);
  const [startX = NaN, startY = NaN, firstX = NaN, firstY = NaN, ...rest] = numbers;
  let from = { x: startX, y: startY };
  let out = { x: firstX, y: firstY };
  const dots: Dot[] = [from];
  for (let index = 0; index < rest.length; index += 4) {
    const [backX = NaN, backY = NaN, endX = NaN, endY = NaN] = rest.slice(index, index + 4);
    for (let step = 1; step <= steps; step += 1) {
      dots.push({
        x: cubic(from.x, out.x, backX, endX, step / steps),
        y: cubic(from.y, out.y, backY, endY, step / steps),
      });
    }
    from = { x: endX, y: endY };
    out = { x: 2 * endX - backX, y: 2 * endY - backY };
  }
  return dots;
}

export function veilsOf(paths: readonly string[], steps = 6): DrawnVeil[] {
  return paths.map((path) => {
    const [, upper = '', lower = ''] = /^M([^L]+)L([^Z]+)Z$/.exec(path) ?? [];
    return { upper: along(upper, steps), lower: along(lower, steps) };
  });
}

// Past the edges of the screen, nothing shows.
export function seenDots(paths: readonly string[], steps?: number): Dot[] {
  return veilsOf(paths, steps)
    .flatMap(({ upper, lower }) => [...upper, ...lower])
    .filter(({ x }) => x >= 0 && x <= WAVE_WIDTH);
}

export function heightAt(edge: readonly Dot[], x: number): number {
  for (let index = 1; index < edge.length; index += 1) {
    const [before, after] = [edge[index - 1], edge[index]];
    if (before === undefined || after === undefined) break;
    if (Math.min(before.x, after.x) > x || Math.max(before.x, after.x) < x) continue;
    return before.y + ((after.y - before.y) * (x - before.x)) / (after.x - before.x || 1);
  }
  return NaN;
}
