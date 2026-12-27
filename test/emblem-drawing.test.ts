import { RANKS } from '@/domain/ranks';
import { emblemDrawing, type EmblemOf } from '@/ui/emblem-drawing';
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
