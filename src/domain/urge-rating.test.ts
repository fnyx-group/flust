import * as fc from 'fast-check';

import { HIGHEST_RATING, ratingChange, waveRise } from '@/domain/urge-rating';

const ratings = fc.integer({ min: 0, max: HIGHEST_RATING });

it('says only which of the two numbers is higher', async () => {
  expect(ratingChange(9, 5)).toBe('lower');
  expect(ratingChange(0, 0)).toBe('same');
  expect(ratingChange(4, 8)).toBe('higher');
  await fc.assert(
    fc.property(ratings, ratings, (before, after) => {
      const back = { lower: 'higher', same: 'same', higher: 'lower' } as const;
      return ratingChange(after, before) === back[ratingChange(before, after)];
    }),
  );
});

it('draws a higher wave for a higher number, and never none', () => {
  const rises = Array.from({ length: HIGHEST_RATING + 1 }, (_, rating) => waveRise(rating));
  expect(rises[0]).toBeGreaterThan(0);
  expect(rises).toEqual([...rises].sort((a, b) => a - b));
  expect(new Set(rises).size).toBe(rises.length);
  expect(rises.at(-1)).toBeCloseTo(1);
});
