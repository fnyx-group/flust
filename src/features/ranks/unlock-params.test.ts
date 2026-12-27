import {
  fromUnlockParams,
  isSealScreen,
  toSealParams,
  toUnlockParams,
} from '@/features/ranks/unlock-params';

describe('unlock route parameters', () => {
  it('round-trips the unlocked ranks and the total', () => {
    const data = fromUnlockParams(toUnlockParams(['novice', 'apprentice', 'initiate'], 9));
    if (data?.kind !== 'rank') throw new Error('Expected a rank');
    expect(data.unlock.highest.id).toBe('initiate');
    expect(data.unlock.others.map((rank) => rank.id)).toEqual(['novice', 'apprentice']);
    expect(data.seal).toBeNull();
    expect(data.totalCleanDays).toBe(9);
  });

  it('round-trips Ocean with the seal reached at the same time', () => {
    const data = fromUnlockParams(toUnlockParams(['scarlet-mage', 'free-soul'], 800, 2));
    expect(data).toMatchObject({ kind: 'rank', seal: 2, totalCleanDays: 800 });
  });

  it('round-trips a seal alone, shown with the Ocean emblem', () => {
    expect(fromUnlockParams(toSealParams(3, 1095))).toMatchObject({
      kind: 'seal',
      rank: { id: 'free-soul' },
      seal: 3,
      totalCleanDays: 1095,
    });
  });

  it.each([
    [{}],
    [{ ranks: 'novice' }],
    [{ ranks: 'novice', days: '-1' }],
    [{ ranks: 'novice', days: '1.5' }],
    [{ ranks: 'novice', days: '' }],
    [{ ranks: 'emperor', days: '1' }],
    [{ ranks: '', days: '1' }],
    [{ ranks: ['novice'], days: '1' }],
    [{ days: '1' }],
    [{ seal: '1', days: '400' }],
    [{ seal: 'II', days: '800' }],
    [{ seal: '12345', days: '800' }],
    [{ seal: ['2'], days: '800' }],
    [{ ranks: 'novice', seal: '2', days: '800' }],
    [{ seal: '9', days: '1' }],
    [{ ranks: 'free-soul', seal: '3', days: '800' }],
  ])('refuses malformed parameters: %p', (params) => {
    expect(fromUnlockParams(params)).toBeNull();
  });
});

it('gives the colors of a seal only to a seal alone', () => {
  expect(isSealScreen(toSealParams(2, 730))).toBe(true);
  expect(isSealScreen(toUnlockParams(['free-soul'], 800, 2))).toBe(false);
  expect(isSealScreen({ seal: '2', days: 'many' })).toBe(false);
  expect(isSealScreen(undefined)).toBe(false);
});
