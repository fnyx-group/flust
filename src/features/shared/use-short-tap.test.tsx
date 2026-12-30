import { renderHook } from '@testing-library/react-native';
import type { GestureResponderEvent } from 'react-native';

import { useShortTap } from '@/features/shared/use-short-tap';

type Finger = { x?: number; y?: number; at?: number; others?: number; scrolled?: number };

// A finger at a place of a view that starts 20 points from the left of the screen and 300 from its
// top. `scrolled` is how far the view has gone up under it, and `others` the fingers on the screen besides
// it. As on a phone, `touches` has no finger that has just left.
function event({ x = 100, y = 40, at = 0, others = 0, scrolled = 0 }: Finger, left = false) {
  return {
    nativeEvent: {
      locationX: x,
      locationY: y + scrolled,
      pageX: 20 + x,
      pageY: 300 + y,
      timestamp: 5_000 + at,
      touches: Array.from({ length: others + (left ? 0 : 1) }),
    },
  } as unknown as GestureResponderEvent;
}

async function touching() {
  const onTap = jest.fn();
  const { result, rerender } = await renderHook(() => useShortTap(onTap));
  return {
    onTap,
    rerender,
    start: (finger: Finger = {}) => result.current.onTouchStart?.(event(finger)),
    move: (finger: Finger = {}) => result.current.onTouchMove?.(event(finger)),
    end: (finger: Finger = {}) => result.current.onTouchEnd?.(event(finger, true)),
    cancel: () => result.current.onTouchCancel?.(event({}, true)),
  };
}

it('tells a short tap once, where the finger came down', async () => {
  const { onTap, start, move, end } = await touching();
  start({ x: 100, y: 40 });
  move({ x: 103, y: 44, at: 60 });
  end({ x: 104, y: 45, at: 390 });
  expect(onTap.mock.calls).toEqual([[{ x: 100, y: 40 }]]);
});

it('tells each tap of a row', async () => {
  const { onTap, start, end } = await touching();
  for (let tap = 0; tap < 5; tap += 1) {
    start({ x: 50 * tap, at: 200 * tap });
    end({ x: 50 * tap, at: 200 * tap + 80 });
  }
  expect(onTap.mock.calls.map(([{ x }]: [{ x: number }]) => x)).toEqual([0, 50, 100, 150, 200]);
});

it('leaves a hold alone, however still the finger is', async () => {
  const { onTap, start, end } = await touching();
  start();
  end({ at: 400 });
  expect(onTap).not.toHaveBeenCalled();
});

it('leaves a drag alone, even one that comes back or ends quickly', async () => {
  const { onTap, start, move, end } = await touching();
  start();
  move({ x: 111, at: 50 });
  end({ at: 100 });
  start();
  end({ y: 51, at: 100 });
  expect(onTap).not.toHaveBeenCalled();
});

// On iOS, a scroll may leave the touch to the view, which goes along with the finger.
it('leaves a scroll alone when the view stays under the finger', async () => {
  const { onTap, start, move, end } = await touching();
  start({ y: 40 });
  move({ y: 20, scrolled: 20, at: 60 });
  end({ y: 0, scrolled: 40, at: 120 });
  expect(onTap).not.toHaveBeenCalled();
});

// On Android, it takes the touch away.
it('forgets a touch that the scroll takes', async () => {
  const { onTap, start, end, cancel } = await touching();
  start();
  cancel();
  end({ at: 50 });
  expect(onTap).not.toHaveBeenCalled();
});

it('leaves two fingers alone', async () => {
  const { onTap, start, end } = await touching();
  start();
  start({ x: 200, others: 1, at: 20 });
  end({ x: 200, others: 1, at: 60 });
  end({ at: 80 });
  expect(onTap).not.toHaveBeenCalled();
});

// On iOS, a finger that comes down next to the view is not told to it.
it('leaves a tap alone while another finger is somewhere else on the screen', async () => {
  const { onTap, start, end } = await touching();
  start();
  end({ others: 1, at: 80 });
  expect(onTap).not.toHaveBeenCalled();
  start({ at: 500 });
  end({ at: 580 });
  expect(onTap).toHaveBeenCalledTimes(1);
});

it('never asks to answer a touch, so that a scroll starts from the view', async () => {
  const { result } = await renderHook(() => useShortTap(jest.fn()));
  expect(Object.keys(result.current).sort()).toEqual([
    'onTouchCancel',
    'onTouchEnd',
    'onTouchMove',
    'onTouchStart',
  ]);
});

it('keeps a tap through a new drawing of the screen', async () => {
  const { onTap, start, end, rerender } = await touching();
  start();
  await rerender(undefined);
  end({ at: 80 });
  expect(onTap).toHaveBeenCalledTimes(1);
});
