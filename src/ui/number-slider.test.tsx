import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  createGestureController,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils';

import { ignoreLateTaps } from '@/ui/late-taps';
import { NumberSlider } from '@/ui/number-slider';
import { incrementAtOnce } from '@test/at-once';

// Wide enough for ten steps of 20 points, plus the thumb.
const WIDTH = 228;
const at = (number: number) => 14 + number * 20;

const changed = jest.fn();

function Slider() {
  const [value, setValue] = useState(7);
  return (
    <GestureHandlerRootView>
      <NumberSlider
        label="Strength"
        value={value}
        most={10}
        spokenValue={`${value} out of 10`}
        ends={['Low', 'High']}
        onChange={(next) => {
          changed(next);
          setValue(next);
        }}
      />
    </GestureHandlerRootView>
  );
}

const slider = () => screen.getByRole('adjustable', { name: 'Strength' });
const value = () => slider().props.accessibilityValue as unknown;
const adjust = (actionName: string) =>
  fireEvent(slider(), 'accessibilityAction', { nativeEvent: { actionName } });

beforeEach(async () => {
  jest.useFakeTimers();
  changed.mockClear();
  await render(<Slider />);
  await fireEvent(slider(), 'layout', { nativeEvent: { layout: { width: WIDTH } } });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
});
afterEach(() => jest.useRealTimers());

const tap = (x: number) =>
  act(async () => {
    const finger = createGestureController(getByGestureTestId('slider-tap'));
    finger.begin({ x });
    finger.activate({ x });
    finger.end({ x });
  });

it('says its value and its scale, and changes one by one with a screen reader', async () => {
  expect(value()).toEqual({ min: 0, max: 10, now: 7, text: '7 out of 10' });
  await adjust('increment');
  await adjust('increment');
  expect(value()).toMatchObject({ now: 9 });
  await adjust('increment');
  await adjust('increment');
  expect(value()).toMatchObject({ now: 10 });
  await adjust('decrement');
  expect(value()).toMatchObject({ now: 9 });
});

it('counts each change when they come faster than it is drawn', async () => {
  await incrementAtOnce(slider(), slider());
  expect(value()).toMatchObject({ now: 9 });
});

it('draws its thumb once its width is known', async () => {
  const thumb = () => screen.queryByTestId('slider-thumb', { includeHiddenElements: true });
  expect(thumb()).toHaveStyle({ left: at(7) - at(0) });
  await fireEvent(slider(), 'layout', { nativeEvent: { layout: { width: 0 } } });
  expect(thumb()).toBeNull();
});

it('goes where it is tapped, and to its ends', async () => {
  for (const [x, number] of [
    [at(3), 3],
    [at(8) + 9, 8],
    [0, 0],
    [WIDTH, 10],
  ] as const) {
    await tap(x);
    expect(value()).toMatchObject({ now: number });
  }
});

it('is not changed by a tap that was meant for what was there before', async () => {
  ignoreLateTaps();
  await tap(at(2));
  expect(value()).toMatchObject({ now: 7 });
});

it('goes back with a finger that is faster than it is drawn', async () => {
  const finger = createGestureController(getByGestureTestId('slider-drag'));
  await act(async () => {
    finger.begin({ x: at(7) });
    finger.activate({ x: at(7) });
    finger.update({ x: at(5) });
    finger.update({ x: at(7) });
    finger.end({ x: at(7) });
  });
  expect(value()).toMatchObject({ now: 7 });
});

it('follows a drag, and draws only when the number changes', async () => {
  const finger = createGestureController(getByGestureTestId('slider-drag'));
  await act(async () => {
    finger.begin({ x: at(7) });
    finger.activate({ x: at(7) });
  });
  for (let x = at(7); x >= at(4); x -= 2) await act(async () => finger.update({ x }));
  expect(value()).toMatchObject({ now: 4 });
  await act(async () => finger.update({ x: -300 }));
  expect(value()).toMatchObject({ now: 0 });
  await act(async () => finger.end({ x: -300 }));
  expect(changed.mock.calls.flat()).toEqual([6, 5, 4, 0]);
});
