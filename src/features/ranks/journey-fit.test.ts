import {
  CURRENT_RANK_EMBLEM_MIN,
  currentRankEmblemMax,
  fitCurrentRank,
  journeySpacing,
  type JourneyHeights,
} from '@/features/ranks/journey-fit';

// As laid out in English on an iPhone of 402 by 874 points, at the default text size.
const HEIGHTS: JourneyHeights = { header: 48, name: 42, progress: 81, week: 52, rows: 233 };
const IPHONE = { available: 729, windowHeight: 874, heights: HEIGHTS };

// Down to the tab bar.
function heightWith(emblem: number, { header, name, progress, week, rows }: JourneyHeights) {
  const { blocks, underEmblem, underRows } = journeySpacing;
  const rank = emblem + underEmblem + name + blocks + progress;
  return header + blocks + rank + blocks + week + blocks + rows + underRows;
}

describe('fitCurrentRank', () => {
  it('makes the emblem smaller, so that the last row shows on a usual iPhone', () => {
    const emblem = fitCurrentRank(IPHONE);
    expect(emblem).toBe(161);
    expect(heightWith(emblem, HEIGHTS)).toBeLessThanOrEqual(IPHONE.available);
    expect(heightWith(currentRankEmblemMax(874), HEIGHTS)).toBeGreaterThan(IPHONE.available);
  });

  it('takes all the room there is, and no more', () => {
    for (let available = 680; available < 760; available += 0.5) {
      const emblem = fitCurrentRank({ ...IPHONE, available });
      const left = available - heightWith(emblem, HEIGHTS);
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left).toBeLessThan(1);
    }
  });

  it('keeps its full size on a high screen', () => {
    expect(fitCurrentRank({ ...IPHONE, available: 1100, windowHeight: 1300 })).toBe(200);
  });

  it('stops at its smallest size when the rows cannot all show', () => {
    expect(fitCurrentRank({ ...IPHONE, available: 540, windowHeight: 667 })).toBe(
      CURRENT_RANK_EMBLEM_MIN,
    );
  });

  it('stays under a quarter of the height of a very low window', () => {
    expect(fitCurrentRank({ ...IPHONE, available: 180, windowHeight: 320 })).toBe(80);
  });
});
