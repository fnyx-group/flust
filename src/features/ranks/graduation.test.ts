import * as fc from 'fast-check';

import { rankStanding } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_HOUR } from '@/domain/time';
import { graduationOf } from '@/features/ranks/graduation';
import { journeyOf } from '@test/arbitraries';

const START = Date.UTC(2026, 0, 1, 12);
const after = (ms: number) => graduationOf(rankStanding(journeyOf(START), [], START + ms));

it('shows the hours of the first day', () => {
  expect(after(0)).toEqual({ marks: 24, filled: 0 });
  expect(after(7.7 * MS_PER_HOUR)).toEqual({ marks: 24, filled: 7 });
});

it('shows one mark per day up to the next rank', () => {
  expect(after(2 * MS_PER_DAY)).toEqual({ marks: 3, filled: 2 });
  expect(after(54 * MS_PER_DAY)).toEqual({ marks: 60, filled: 54 });
});

it('gives several days to a mark past 60 days', () => {
  expect(after(200 * MS_PER_DAY)).toEqual({ marks: 60, filled: 44 });
});

it('starts again with each year after the last rank', () => {
  expect(after(730 * MS_PER_DAY)).toEqual({ marks: 60, filled: 0 });
  expect(after((730 + 183) * MS_PER_DAY)).toEqual({ marks: 60, filled: 30 });
});

// Half a day lost to a lapse backdated to the first day takes 730 days back to 729.
it('is empty when the total falls under the year of a seal already announced', () => {
  const journey = journeyOf(START, [START + 0.5 * MS_PER_DAY]);
  const standing = rankStanding(journey, [], START + 730.2 * MS_PER_DAY, 2);
  expect(graduationOf(standing)).toEqual({ marks: 60, filled: 0 });
});

it('is never full before the next rank is reached', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 0, max: 2_000 * 24 }), (hours) => {
      const { marks, filled } = after(hours * MS_PER_HOUR);
      expect(filled).toBeGreaterThanOrEqual(0);
      expect(filled).toBeLessThan(marks);
    }),
  );
});
