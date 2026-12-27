import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useTheme as useNavigationTheme } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, TextInput } from 'react-native';

import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppTheme } from '@/features/appearance/app-theme';
import { applyTheme } from '@/features/appearance/theme-choice';
import { PHONE_THEME } from '@/features/appearance/theme-preference';
import { RootErrorBoundary } from '@/features/errors/root-error-boundary';
import { themes } from '@/ui/palettes';
import { useTheme } from '@/ui/theme-context';
import { fakePhoneTheme } from './fakes/fake-phone-theme';

const mockDarkSystemBars = jest.fn(async (_dark: boolean) => undefined);
// The preset replaces the hook with one that always says light.
jest.unmock('react-native/Libraries/Utilities/useColorScheme');
jest.mock('react-native/Libraries/Utilities/NativeAppearance', () => ({
  __esModule: true,
  default: jest.requireActual<typeof import('./fakes/fake-phone-theme')>('./fakes/fake-phone-theme')
    .nativeAppearance,
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { setDarkSystemBars: (dark: boolean) => mockDarkSystemBars(dark) },
}));
jest.mock('expo-status-bar', () => ({ StatusBar: jest.fn(() => null) }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn(async () => undefined) }));
jest.mock('@/data/native', () => ({ errorLog: { record: async () => undefined } }));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const LIGHT = themes.light.colors.background;
const DARK = themes.dark.colors.background;

// The background of each render, the first one included.
let drawn: string[] = [];

function Probe() {
  const { dark, colors } = useTheme();
  const navigation = useNavigationTheme();
  drawn.push(colors.background);
  return (
    <>
      <Text testID="app">{colors.background}</Text>
      <Text testID="navigation">{`${navigation.dark} ${String(navigation.colors.background)}`}</Text>
      <TextInput testID="field" keyboardAppearance={dark ? 'dark' : 'light'} />
    </>
  );
}

const background = () => screen.getByTestId('app').props.children as string;
const statusBar = () => jest.mocked(StatusBar).mock.lastCall?.[0].style;
const settle = () => act(async () => undefined);

async function open() {
  await render(
    <AppTheme>
      <Probe />
    </AppTheme>,
  );
  await settle();
}

beforeEach(() => {
  drawn = [];
  applyTheme(PHONE_THEME);
  fakePhoneTheme.change('dark');
  fakePhoneTheme.forget();
  mockDarkSystemBars.mockClear();
});
// The choice is never written in clear on the phone.
afterEach(() => expect(SystemUI.setBackgroundColorAsync).not.toHaveBeenCalled());

// The splash screen is dark, and so is what comes before storage opens. The system is asked for
// nothing yet: that would hide the phone's theme, and show a dark screen once it has to be light.
it.each(['light', 'dark'] as const)(
  'is dark until the choice is known, then takes the theme of a %s phone at once',
  async (phone) => {
    applyTheme(null);
    fakePhoneTheme.change(phone);
    await open();
    expect(new Set(drawn)).toEqual(new Set([DARK]));
    expect(statusBar()).toBe('light');
    expect(mockDarkSystemBars).toHaveBeenLastCalledWith(true);
    expect(fakePhoneTheme.requests()).toEqual([]);

    drawn = [];
    await act(async () => applyTheme(PHONE_THEME));
    expect(background()).toBe(themes[phone].colors.background);
    expect(drawn).not.toContain(phone === 'light' ? DARK : LIGHT);
    expect(fakePhoneTheme.requests()).toEqual(['auto']);
  },
);

it.each(['light', 'dark'] as const)(
  'draws nothing but the chosen %s theme once it is known',
  async (choice) => {
    applyTheme(null);
    fakePhoneTheme.change(choice === 'light' ? 'dark' : 'light');
    await open();
    drawn = [];
    await act(async () => applyTheme(choice));
    expect(background()).toBe(themes[choice].colors.background);
    expect(drawn).not.toContain(choice === 'light' ? DARK : LIGHT);
    expect(fakePhoneTheme.asked()).toBe(choice);
  },
);

it('follows the phone when asked to, down to the system bars', async () => {
  fakePhoneTheme.change('light');
  await open();
  expect(background()).toBe(LIGHT);
  expect(screen.getByTestId('navigation')).toHaveTextContent(`false ${LIGHT}`);
  expect(statusBar()).toBe('dark');
  expect(mockDarkSystemBars).toHaveBeenLastCalledWith(false);

  await act(async () => fakePhoneTheme.change('dark'));
  expect(background()).toBe(DARK);
  expect(screen.getByTestId('navigation')).toHaveTextContent(`true ${DARK}`);
  expect(statusBar()).toBe('light');
  expect(mockDarkSystemBars).toHaveBeenLastCalledWith(true);
  expect(fakePhoneTheme.requests()).toEqual(['auto']);
});

it('paints the root in the background color', async () => {
  fakePhoneTheme.change('light');
  await open();
  const root = screen.getByTestId('app').parent;
  expect(StyleSheet.flatten(root?.props.style)).toMatchObject({ flex: 1, backgroundColor: LIGHT });
});

it('keeps the chosen theme when the phone changes, and gives it to the system', async () => {
  await open();
  await act(async () => applyTheme('light'));
  expect(background()).toBe(LIGHT);
  expect(fakePhoneTheme.asked()).toBe('light');

  await act(async () => fakePhoneTheme.change('light'));
  await act(async () => fakePhoneTheme.change('dark'));
  expect(background()).toBe(LIGHT);
});

it('goes back to what the phone shows now', async () => {
  await open();
  await act(async () => applyTheme('dark'));
  await act(async () => fakePhoneTheme.change('light'));
  expect(background()).toBe(DARK);

  await act(async () => applyTheme(PHONE_THEME));
  expect(fakePhoneTheme.asked()).toBe('auto');
  expect(background()).toBe(LIGHT);
});

// A change of the font size recreates the Android activity, which forgets the chosen theme.
it('asks the system again when Android recreates the activity', async () => {
  await open();
  await act(async () => applyTheme('light'));
  await screen.unmount();
  fakePhoneTheme.forget();
  mockDarkSystemBars.mockClear();

  await open();
  expect(background()).toBe(LIGHT);
  expect(fakePhoneTheme.asked()).toBe('light');
  expect(mockDarkSystemBars).toHaveBeenLastCalledWith(false);
});

// With the filter on, flust swiped away keeps its JavaScript, which hears nothing of the phone.
it('reopens in the theme the phone took while no activity was there', async () => {
  await open();
  for (const [theme, expected] of [
    ['light', LIGHT],
    ['dark', DARK],
    ['light', LIGHT],
  ] as const) {
    await screen.unmount();
    fakePhoneTheme.swipeAway();
    fakePhoneTheme.change(theme);
    drawn = [];
    fakePhoneTheme.reopen();
    await open();
    expect(new Set(drawn)).toEqual(new Set([expected]));
    expect(statusBar()).toBe(theme === 'dark' ? 'light' : 'dark');
  }

  // A change with flust open is still heard.
  await act(async () => fakePhoneTheme.change('dark'));
  expect(background()).toBe(DARK);
});

it('keeps what is being typed when the theme changes', async () => {
  fakePhoneTheme.change('light');
  await open();
  const field = screen.getByTestId('field');
  await fireEvent.changeText(field, 'A few words');
  await act(async () => fakePhoneTheme.change('dark'));
  expect(background()).toBe(DARK);
  expect(screen.getByTestId('field')).toBe(field);
});

it.each([
  ['light', 'light'],
  [null, 'dark'],
] as const)('gives the last fallback the theme too: %s chosen, %s', async (choice, shown) => {
  applyTheme(choice);
  fakePhoneTheme.change('light');
  await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 400, height: 800 },
        insets: { top: 0, right: 0, bottom: 0, left: 0 },
      }}
    >
      <RootErrorBoundary error={new Error('test')} retry={async () => undefined} />
    </SafeAreaProvider>,
  );
  expect(statusBar()).toBe(shown === 'light' ? 'dark' : 'light');
  expect(mockDarkSystemBars).toHaveBeenLastCalledWith(shown === 'dark');
  const title = screen.getAllByRole('header')[0];
  expect(StyleSheet.flatten(title?.props.style)).toMatchObject({
    color: themes[shown].colors.text,
  });
});
