import { act, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { TimeWheelSheet } from '@/features/reminders/time-wheel-sheet';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { isLateTap } from '@/ui/late-taps';
import { OptionSheet } from '@/ui/option-sheet';
import { OverlaysHiddenContext } from '@/ui/overlays';

const nothing = () => undefined;
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
const over = (sheet: ReactElement | null, locked = false) => (
  <SafeAreaProvider initialMetrics={METRICS}>
    <OverlaysHiddenContext value={locked}>{sheet}</OverlaysHiddenContext>
  </SafeAreaProvider>
);
const pass = () => act(async () => jest.advanceTimersByTimeAsync(400));

const confirm = (visible: boolean) => (
  <ConfirmSheet
    visible={visible}
    title="Leave?"
    confirmLabel="Leave"
    cancelLabel="Stay"
    onConfirm={nothing}
    onCancel={nothing}
  />
);
const options = (visible: boolean) => (
  <OptionSheet
    visible={visible}
    title="Where"
    closeLabel="Close"
    options={[{ key: 'work', label: 'Work' }]}
    selected={null}
    onSelect={nothing}
    onClose={nothing}
  />
);
const wheels = (
  <TimeWheelSheet
    title="Evening"
    minute={1260}
    language="en"
    hour12={false}
    labels={{
      hours: 'Hours',
      minutes: 'Minutes',
      period: 'Period',
      save: 'Save',
      cancel: 'Cancel',
    }}
    onSave={nothing}
    onCancel={nothing}
  />
);

// One clock for the file, as in one run of the app.
beforeAll(() => jest.useFakeTimers());
afterAll(() => jest.useRealTimers());

it.each([
  ['that asks', confirm(false), confirm(true)],
  ['of options', options(false), options(true)],
  ['of a time', null, wheels],
])('holds taps back as a sheet %s opens, closes, or goes away open', async (_, closed, open) => {
  await pass();
  const { rerender, unmount } = await render(over(closed));
  // A closed one changes nothing on the screen.
  expect(isLateTap()).toBe(false);
  for (const sheet of [open, closed, open]) {
    await rerender(over(sheet));
    expect(isLateTap()).toBe(true);
    await pass();
    expect(isLateTap()).toBe(false);
  }
  await unmount();
  expect(isLateTap()).toBe(true);
});

it.each([
  ['that asks', confirm(false)],
  ['of options', options(false)],
])('changes nothing as a closed sheet %s goes away', async (_, closed) => {
  await pass();
  const { rerender } = await render(over(closed));
  await rerender(over(null));
  expect(isLateTap()).toBe(false);
});
