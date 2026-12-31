import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { getLocales } from 'expo-localization';
import { BackHandler, Linking } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { recordError } from '@/features/errors/report-error';
import { HelpInPlace } from '@/features/help/help-in-place';
import { createI18n } from '@/lib/i18n';

jest.mock('@/features/errors/report-error', () => ({
  recordError: jest.fn(async () => undefined),
}));
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'fr', regionCode: 'FR' }]),
}));

const french = createI18n('fr');
const BACK = { timeStamp: 0 } as Parameters<Parameters<typeof BackHandler.addEventListener>[1]>[0];

async function show(props: Partial<Parameters<typeof HelpInPlace>[0]> = {}) {
  const onBack = jest.fn();
  await render(
    <I18nextProvider i18n={french}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 360, height: 780 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <HelpInPlace onBack={onBack} {...props} />
      </SafeAreaProvider>
    </I18nextProvider>,
  );
  return onBack;
}

afterEach(() => jest.restoreAllMocks());

// React also writes in the console the error that a boundary caught.
const quiet = () => jest.spyOn(console, 'error').mockImplementation(() => undefined);

it.each([
  [
    'the dates of the phone',
    () => {
      jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
        throw new Error('No data for this language');
      });
    },
  ],
  [
    'the translations',
    () => {
      jest.spyOn(french, 't').mockImplementation(() => {
        throw new Error('No translations');
      });
      jest.spyOn(french, 'getFixedT').mockImplementation(() => {
        throw new Error('No translations');
      });
    },
  ],
])('still gives the numbers when %s fail', async (_, fail) => {
  quiet();
  fail();
  const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const onBack = await show();
  expect(screen.getByRole('header', { name: "Besoin d'aide ?" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: '3114, Prévention du suicide' }));
  expect(openURL).toHaveBeenLastCalledWith('tel:3114');
  // This one is reached by text message.
  await fireEvent.press(screen.getByRole('button', { name: /^114, / }));
  expect(openURL).toHaveBeenLastCalledWith('sms:114');
  await fireEvent.press(screen.getByRole('button', { name: 'Retour' }));
  expect(onBack).toHaveBeenCalledTimes(1);
  expect(recordError).toHaveBeenCalled();
});

it('writes a number to dial by hand in the bare list, without a button', async () => {
  quiet();
  jest
    .mocked(getLocales)
    .mockReturnValue([{ languageCode: 'fr', regionCode: 'CL' }] as unknown as ReturnType<
      typeof getLocales
    >);
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
    throw new Error('No data for this language');
  });
  await show();
  expect(
    screen.getByText(/^\*4141, Prévention du suicide\. Compose-le toi-même/),
  ).toBeOnTheScreen();
  expect(screen.getByLabelText(/^étoile 4 1 4 1, Prévention du suicide/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /4141/ })).toBeNull();
  expect(screen.getByRole('button', { name: '131, SAMU' })).toBeOnTheScreen();
});

it('gives the numbers that hold anywhere when the phone does not say its country', async () => {
  jest.mocked(getLocales).mockImplementation(() => {
    throw new Error('No locale');
  });
  await show();
  expect(screen.getByRole('button', { name: 'Pays, Autre pays' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: /^Appeler le 1 1 2/ })).toBeOnTheScreen();
});

it('leaves the back button of Android alone under another screen', async () => {
  const listen = jest.spyOn(BackHandler, 'addEventListener');
  await show({ inView: false });
  expect(listen).not.toHaveBeenCalled();
  const onBack = await show();
  let answered: boolean | null | undefined;
  await act(async () => void (answered = listen.mock.lastCall?.[1](BACK)));
  expect(answered).toBe(true);
  expect(onBack).toHaveBeenCalledTimes(1);
});
