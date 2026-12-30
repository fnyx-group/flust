import type { Veils } from '@/ui/palettes';

// From the back to the front, as wavePaths gives them (src/ui/wave.ts).
export const veilNames = ['back', 'second', 'third', 'front'] as const;
export type VeilName = (typeof veilNames)[number];

type ColorName = 'deep' | 'mid' | 'bright';

// The colors of a veil on the left, in the middle and on the right. Two neighbors never have the same
// one at the same place, which is what tells them apart.
const FALLS: readonly [ColorName, ColorName, ColorName] = ['mid', 'bright', 'deep'];
const RISES: readonly [ColorName, ColorName, ColorName] = ['deep', 'mid', 'bright'];
const SHADES = { back: FALLS, second: RISES, third: FALLS, front: RISES } as const;

// Between two colors, a gradient goes straight: a turn at a color would show as an upright crease in
// the veil. In this many steps, it leaves each one and gets to the next one softly.
const STEPS = 6;

function mixed(from: string, to: string, share: number): string {
  const part = (color: string, at: number) => parseInt(color.slice(at, at + 2), 16);
  const parts = [1, 3, 5].map((at) =>
    Math.round(part(from, at) + (part(to, at) - part(from, at)) * share),
  );
  return `#${parts.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

type ShadeStop = { readonly at: number; readonly color: string; readonly opacity: number };

export function veilShade(veils: Veils, name: VeilName): readonly ShadeStop[] {
  const [left, middle, right] = SHADES[name];
  const { sides, middle: inside } = veils.opacity;
  const half = (from: ColorName, to: ColorName, start: number, opaque: [number, number]) =>
    Array.from({ length: STEPS + 1 }, (_, step) => {
      const share = (1 - Math.cos((Math.PI * step) / STEPS)) / 2;
      return {
        at: start + step / (2 * STEPS),
        color: mixed(veils[from], veils[to], share),
        opacity: opaque[0] + (opaque[1] - opaque[0]) * share,
      };
    });
  return [
    ...half(left, middle, 0, [sides, inside]),
    ...half(middle, right, 0.5, [inside, sides]).slice(1),
  ];
}
