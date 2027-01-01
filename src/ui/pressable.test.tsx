import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ignoreLateTaps } from '@/ui/late-taps';
import { Pressable } from '@/ui/pressable';
import { touch } from '@test/touch';

const press = jest.fn();
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));
const button = () => screen.getByRole('button');

// One clock for the file, as in one run of the app.
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());
beforeEach(async () => {
  press.mockClear();
  await render(
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <Text>Go</Text>
    </Pressable>,
  );
  await pass(1_000);
});

// The two halves of a touch.
const TOUCH = { nativeEvent: { pageX: 0, pageY: 0, touches: [], changedTouches: [] } };
const send = (event: string) =>
  fireEvent(button(), event, {
    ...TOUCH,
    persist: () => undefined,
    currentTarget: { measure: () => undefined },
  });

it('answers a touch, and shows it', async () => {
  await send('responderGrant');
  expect(button()).toHaveStyle({ opacity: 0.8 });
  await pass(130);
  await send('responderRelease');
  expect(press).toHaveBeenCalledTimes(1);
  expect(button()).toHaveStyle({ opacity: 1 });
});

it('drops a touch that begins just after something came, and does not look pressed', async () => {
  ignoreLateTaps();
  await pass(200);
  await send('responderGrant');
  expect(button()).toHaveStyle({ opacity: 1 });
  // However long it lasts.
  await pass(300);
  await send('responderRelease');
  expect(press).not.toHaveBeenCalled();
  await touch(button());
  expect(press).toHaveBeenCalledTimes(1);
});

// A tap shorter than the time a press shows ends before the control is drawn as released.
it('drops a very short one too', async () => {
  ignoreLateTaps();
  await send('responderGrant');
  await send('responderRelease');
  expect(press).not.toHaveBeenCalled();
  await pass(400);
  await touch(button());
  expect(press).toHaveBeenCalledTimes(1);
});

it('gives a touch up to a scroll, and holds nothing back after it', async () => {
  ignoreLateTaps();
  await send('responderGrant');
  await send('responderTerminate');
  await pass(200);
  // The press of a screen reader on Android, which has no touch and never waits.
  await fireEvent.press(button());
  expect(press).toHaveBeenCalledTimes(1);
});

it('drops a touch on a control that has just come alone, and on no other', async () => {
  const other = jest.fn();
  await screen.rerender(
    <>
      <Pressable
        key="other"
        accessibilityRole="button"
        accessibilityLabel="Other"
        onPress={other}
      />
      <Pressable
        key="new"
        accessibilityRole="button"
        accessibilityLabel="New"
        comesAlone
        onPress={press}
      />
    </>,
  );
  const named = (name: string) => screen.getByRole('button', { name });
  await touch(named('New'));
  await touch(named('Other'));
  expect(press).not.toHaveBeenCalled();
  expect(other).toHaveBeenCalledTimes(1);
  await pass(400);
  await touch(named('New'));
  expect(press).toHaveBeenCalledTimes(1);
});
