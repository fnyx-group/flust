import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type TextStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ResetScreen } from '@/features/storage/reset-screen';
import { createI18n } from '@/lib/i18n';
import type { Language } from '@/lib/i18n/language';
import { spacing } from '@/ui/theme';
import { DELIBERATE_MS } from '@/ui/use-deliberate';

import { fontOf, type FontFamily } from './font-file';

// Taps that go on at one place of the screen that erases data nobody can read. Jest draws nothing, so
// the buttons are laid out here from their styles and the real width of their labels: one over the
// other, from the bottom of the screen.

jest.mock('@/data/native', () => ({}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

type Button = ReturnType<typeof screen.getByRole>;
type Place = { button: Button; from: number; to: number };

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };

function textOf(button: Button) {
  const text = button.queryAll((node) => node.type === 'Text')[0];
  const label = text?.children[0];
  if (typeof label !== 'string') throw new Error('A button without a label.');
  return { label, style: StyleSheet.flatten<TextStyle>(text?.props.style as TextStyle) ?? {} };
}

function heightOf(button: Button, width: number, fontScale: number): number {
  const box = StyleSheet.flatten<TextStyle>(button.props.style as TextStyle) ?? {};
  const { label, style } = textOf(button);
  const size = (style.fontSize ?? NaN) * fontScale;
  const font = fontOf(style.fontFamily as FontFamily);
  const room = width - 2 * spacing.screen - 2 * Number(box.paddingHorizontal);
  let lines = 1;
  let line = '';
  for (const word of label.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    const drawn =
      font.width(longer) * size + longer.length * (style.letterSpacing ?? 0) * fontScale;
    if (drawn > room && line !== '') {
      lines += 1;
      line = word;
    } else line = longer;
  }
  const text = lines * (font.ascent + font.descent) * size;
  return Math.max(Number(box.minHeight), text + 2 * Number(box.paddingVertical));
}

function scrolls(button: Button): boolean {
  let host = button.parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  return host !== null;
}

// From the bottom, with the empty place too. The help is not one of them: it is at the top, in what
// scrolls above these buttons.
function places(width: number, fontScale: number): Place[] {
  let at = 0;
  return screen
    .getAllByRole('button', { includeHiddenElements: true })
    .filter((button) => !scrolls(button))
    .reverse()
    .map((button) => {
      const from = at;
      const to = from + heightOf(button, width, fontScale);
      at = to + spacing.m;
      return { button, from, to };
    });
}

const under = (y: number, width: number, fontScale: number) =>
  places(width, fontScale).find(({ from, to }) => y >= from && y <= to)?.button;

const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

async function show(language: Language, width: number, fontScale: number) {
  const window = { width, height: 711, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  const onReset = jest.fn();
  await render(
    <I18nextProvider i18n={createI18n(language)}>
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width, height: 711 },
          insets: { top: 0, right: 0, bottom: 0, left: 0 },
        }}
      >
        <ResetScreen reason="key-missing" onRetry={() => undefined} onReset={onReset} />
      </SafeAreaProvider>
    </I18nextProvider>,
  );
  return onReset;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  Dimensions.set(initial);
  jest.useRealTimers();
});

const PHONES = [
  ['fr', 320, 1],
  ['fr', 320, 2],
  ['fr', 390, 2],
  ['en', 320, 2],
  ['es', 320, 2],
  ['de', 320, 2],
] as const;

it.each(PHONES)('never erase, at any speed, in %s on %d points at %d', async (...phone) => {
  const [language, width, fontScale] = phone;
  for (const every of [80, DELIBERATE_MS / 2, DELIBERATE_MS, 3 * DELIBERATE_MS]) {
    const highest = 260 * fontScale;
    for (let y = 0; y <= highest; y += 13) {
      const onReset = await show(language, width, fontScale);
      for (let tap = 0; tap < 8; tap += 1) {
        await pass(every);
        const button = under(y, width, fontScale);
        if (button !== undefined) await fireEvent.press(button);
      }
      expect(onReset).not.toHaveBeenCalled();
      await screen.unmount();
    }
  }
});

it.each(PHONES)(
  'keep the place of the first step empty, in %s on %d points at %d',
  async (...phone) => {
    const [language, width, fontScale] = phone;
    await show(language, width, fontScale);
    const help = createI18n(language).t('settings.help');
    expect(scrolls(screen.getByRole('button', { name: help }))).toBe(true);
    const [erase, retry, ...others] = places(width, fontScale);
    expect(others).toEqual([]);
    expect(retry?.to).toBeGreaterThan(retry?.from ?? NaN);
    await pass(DELIBERATE_MS);
    await fireEvent.press(erase?.button as Button);
    const [empty, all, cancel] = places(width, fontScale);
    expect(empty).toMatchObject({ from: erase?.from, to: erase?.to });
    expect(empty?.button).toBeDisabled();
    expect(all?.from).toBeGreaterThan(erase?.to ?? NaN);
    expect(cancel?.button).toBeEnabled();
  },
);

it('erases after two deliberate taps, each on its button', async () => {
  const onReset = await show('en', 320, 1);
  await pass(DELIBERATE_MS);
  await fireEvent.press(screen.getByRole('button', { name: 'Erase and start over' }));
  await pass(DELIBERATE_MS);
  await fireEvent.press(screen.getByRole('button', { name: 'Erase everything' }));
  expect(onReset).toHaveBeenCalledTimes(1);
});
