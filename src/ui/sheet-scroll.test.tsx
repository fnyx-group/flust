import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ConfirmSheet } from '@/ui/confirm-sheet';
import { OptionSheet } from '@/ui/option-sheet';

const nothing = () => undefined;
const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
const over = (sheet: ReactElement) => (
  <SafeAreaProvider initialMetrics={METRICS}>{sheet}</SafeAreaProvider>
);
const confirm = (visible: boolean) => (
  <ConfirmSheet
    visible={visible}
    title="Before turning the filter on"
    message="A long text."
    confirmLabel="Turn on"
    cancelLabel="Not now"
    onConfirm={nothing}
    onCancel={nothing}
  />
);
const options = (visible: boolean) => (
  <OptionSheet
    visible={visible}
    title="Country"
    closeLabel="Close"
    options={[{ key: 'fr', label: 'France' }]}
    selected={null}
    onSelect={nothing}
    onClose={nothing}
  />
);

const scroll = () => {
  const [found] = screen.container.queryAll(({ type }) => type === 'RCTScrollView');
  if (found === undefined) throw new Error('Nothing scrolls.');
  return found;
};
const layOut = async (height: number, content: number) => {
  await fireEvent(scroll(), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 350, height } },
  });
  await fireEvent(scroll(), 'contentSizeChange', 350, content);
};
const more = () => screen.queryByTestId('more-below', { includeHiddenElements: true }) !== null;

describe.each([
  ['that asks', confirm],
  ['of options', options],
])('a sheet %s', (_, sheet) => {
  it('shows that its text goes on under the buttons, until its end', async () => {
    const { rerender } = await render(over(sheet(true)));
    await layOut(300, 900);
    expect(more()).toBe(true);
    await fireEvent.scroll(scroll(), { nativeEvent: { contentOffset: { x: 0, y: 600 } } });
    expect(more()).toBe(false);

    // From the top again at the next opening.
    await rerender(over(sheet(false)));
    await rerender(over(sheet(true)));
    await layOut(300, 900);
    expect(more()).toBe(true);
  });

  it('shows nothing when it is whole', async () => {
    await render(over(sheet(true)));
    await layOut(300, 300);
    expect(more()).toBe(false);
  });
});
