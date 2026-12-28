import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { createJourney, type Journey } from '@/domain/journey';
import { MS_PER_DAY } from '@/domain/time';
import { ClockContext } from '@/features/clock/clock-context';
import type { TickClock } from '@/features/clock/minute-clock';
import { StreakCounter } from '@/features/home/streak-counter';
import { createI18n } from '@/lib/i18n';
import { journeyOf } from '@test/arbitraries';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const NOW = Date.UTC(2026, 10, 21, 12);
const clock: TickClock = { now: () => NOW, exactNow: () => NOW, subscribe: () => () => undefined };
const created = createJourney(NOW - 5 * MS_PER_DAY, NOW);
if (!created.ok) throw new Error('The journey fixture is invalid.');
const journey = created.value;

const english = createI18n('en');
const counter = (shown: Journey) => (
  <I18nextProvider i18n={english}>
    <ClockContext value={clock}>
      <StreakCounter journey={shown} />
    </ClockContext>
  </I18nextProvider>
);
const routes = {
  index: () => counter(journey),
  journey: () => <Text>Journey</Text>,
};

describe('StreakCounter', () => {
  it('says that the time seems wrong while it is before the start of the streak', async () => {
    const ahead = journeyOf(NOW - 90 * MS_PER_DAY, [NOW + MS_PER_DAY]);
    await renderRouter({ ...routes, index: () => counter(ahead) });
    const text = "The phone's time seems wrong. Check it.";
    expect(screen.getByRole('button', { name: text })).toBeOnTheScreen();
    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(screen.queryByText(/starting|minute/)).toBeNull();
  });

  // Neither is a number with its unit.
  it.each([
    ['Just starting', journeyOf(NOW - 20_000)],
    ['Under a minute', journeyOf(NOW - 90 * MS_PER_DAY, [NOW - 20_000])],
  ])('says "%s" as one text, in one style', async (phrase, shown) => {
    await renderRouter({ ...routes, index: () => counter(shown) });
    const text = screen.getByText(phrase, { includeHiddenElements: true });
    expect(text.children).toEqual([phrase]);
  });

  // Android recreates the activity when the font size or display size changes: the new root
  // mounts before the old one unmounts, which unbinds expo-router's global router. A tap on the
  // counter then threw "The imperative router is unavailable before the first render has finished."
  it('still opens the journey after a second root mounted and the first unmounted', async () => {
    const first = await renderRouter(routes);
    const second = await renderRouter(routes);
    await first.unmount();

    await fireEvent.press(second.getByRole('button'));

    expect(await screen.findByText('Journey')).toBeOnTheScreen();
  });
});
