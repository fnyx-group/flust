import { RANKS } from '@/domain/ranks';
import { emblemDrawing, emblemLayers, type EmblemOf } from '@/ui/emblem-drawing';
import { PETALS_BOX } from '@/ui/petals';

const river: EmblemOf = { circle: 1, tier: 3, unlocked: true, size: 48 };
const linesIn = (emblem: EmblemOf) => emblemDrawing(emblem).path.split('Z').length - 1;
// On screen, in points.
const strokeOf = (emblem: EmblemOf) =>
  (emblemDrawing(emblem).strokeWidth * emblem.size) / PETALS_BOX;

it('gives each rank its own drawing, locked or not', () => {
  for (const unlocked of [true, false]) {
    const paths = RANKS.map((rank) => emblemDrawing({ ...rank, unlocked, size: 48 }).path);
    expect(new Set(paths).size).toBe(RANKS.length);
  }
});

it('draws fewer lines on a small emblem, so that they stay apart', () => {
  expect([24, 36, 48, 64, 302].map((size) => linesIn({ ...river, size }))).toEqual([
    6, 9, 12, 17, 48,
  ]);
});

it('draws a locked rank as an outline, which its color is not alone to say', () => {
  expect(linesIn({ ...river, unlocked: false })).toBe(2);
  expect(linesIn({ ...river, unlocked: false, size: 302 })).toBe(2);
  expect(strokeOf({ ...river, unlocked: false })).toBeCloseTo(1);
});

it('keeps lines of about the same thickness at every size', () => {
  for (const size of [24, 48, 302]) {
    expect(strokeOf({ ...river, size })).toBeGreaterThan(0.6);
    expect(strokeOf({ ...river, size })).toBeLessThan(1.05);
  }
});

it('builds a drawing once', () => {
  expect(emblemDrawing({ ...river }).path).toBe(emblemDrawing({ ...river, size: 47 }).path);
});

describe('the layers of an emblem that opens', () => {
  const all = RANKS.flatMap(({ circle, tier }) =>
    [142, 240, 302].map((size) => ({ circle, tier, size })),
  );

  it('are the emblem itself, once open', () => {
    for (const emblem of all) {
      const { layers, strokeWidth } = emblemLayers(emblem);
      const whole = emblemDrawing({ ...emblem, unlocked: true });
      expect(layers.map(({ path }) => path).join('')).toBe(whole.path);
      expect(strokeWidth).toBe(whole.strokeWidth);
    }
  });

  it('each fit in their image, and leave whole points around it', () => {
    for (const emblem of all) {
      const { layers, strokeWidth } = emblemLayers(emblem);
      for (const { path, share } of layers) {
        const points = path.split(/[MCZ ]/).flatMap((text) => text.match(/-?\d+/g) ?? []);
        const starts = path
          .split('M')
          .slice(1)
          .map((curve) => curve.split('C')[0] ?? '');
        const tips = starts.map((start) => (start.match(/-?\d+/g) ?? []).map(Number));
        expect(points.length).toBeGreaterThan(0);
        const reach = Math.max(...tips.map(([x = 0, y = 0]) => Math.hypot(x, y)));
        expect(reach + strokeWidth / 2).toBeLessThanOrEqual((share * PETALS_BOX) / 2);
        const around = (emblem.size * (1 - share)) / 2;
        expect(around).toBeCloseTo(Math.round(around));
      }
    }
  });

  it('are folded on one another at the center', () => {
    for (const emblem of all) {
      const { layers } = emblemLayers(emblem);
      const sizes = layers.map(({ share, folded }) => share * folded.scale);
      for (const size of sizes) expect(size).toBeCloseTo(sizes[0] ?? NaN, 1);
      expect(Math.max(...sizes)).toBeLessThan(0.3);
      const turns = layers.map(({ folded }) => folded.turn);
      expect(turns).toEqual([...turns].sort((a, b) => b - a));
    }
  });
});
