import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { FilterLeftScreen } from '@/features/storage/filter-left-screen';
import { createI18n } from '@/lib/i18n';

const mockErase = jest.fn<Promise<void>, []>();
jest.mock('@/data/native', () => ({ eraseFilter: () => mockErase() }));

const i18n = createI18n('en');
const FAILED = "flust still couldn't remove everything.";

async function open() {
  const onContinue = jest.fn();
  const announced = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined)
    .mockClear();
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <I18nextProvider i18n={i18n}>
        <FilterLeftScreen onContinue={onContinue} />
      </I18nextProvider>
    </SafeAreaProvider>,
  );
  return { onContinue, announced };
}

beforeEach(() => {
  mockErase.mockReset();
  jest.replaceProperty(Platform, 'OS', 'ios');
});
afterEach(() => jest.restoreAllMocks());

it('tries once for a double tap, then opens', async () => {
  let cleared: () => void = () => undefined;
  mockErase.mockReturnValue(
    new Promise((resolve) => {
      cleared = resolve;
    }),
  );
  const { onContinue } = await open();
  const retry = screen.getByRole('button', { name: 'Try again' });
  // Both in the same frame, before the button shows as disabled.
  await act(async () => {
    void fireEvent.press(retry);
    void fireEvent.press(retry);
  });
  expect(mockErase).toHaveBeenCalledTimes(1);
  expect(onContinue).not.toHaveBeenCalled();

  await act(async () => cleared());
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('says each failure, aloud too, and can try again', async () => {
  mockErase.mockRejectedValue(new Error('not-cleared'));
  const { onContinue, announced } = await open();
  for (let time = 1; time <= 2; time += 1) {
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
    expect(announced).toHaveBeenCalledTimes(time);
    expect(announced).toHaveBeenLastCalledWith(FAILED);
  }
  expect(onContinue).not.toHaveBeenCalled();
});
