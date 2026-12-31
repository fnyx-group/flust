import { act, renderHook } from '@testing-library/react-native';

import { useHeights } from '@/features/shared/use-heights';

async function measured(...heights: number[]) {
  const { result } = await renderHook(() => useHeights<'rows' | 'title'>());
  for (const height of heights) await act(async () => result.current.record('rows', height));
  return result.current.heights;
}

describe('useHeights', () => {
  it('knows nothing of a part before it is measured', async () => {
    expect(await measured()).toEqual({});
    expect(await measured(0)).toEqual({ rows: 0 });
  });

  it('follows a part that changes height', async () => {
    expect(await measured(128, 129)).toEqual({ rows: 129 });
    expect(await measured(44, 0)).toEqual({ rows: 0 });
  });

  it('leaves out the pixel that the rounding of the edges adds or takes', async () => {
    expect(await measured(128, 128 + 1 / 1.75)).toEqual({ rows: 128 });
    expect(await measured(128, 128 - 1 / 2.75)).toEqual({ rows: 128 });
  });

  it('counts from the height it kept, so that small changes add up', async () => {
    expect(await measured(128, 128.6, 129.2)).toEqual({ rows: 129.2 });
  });
});
