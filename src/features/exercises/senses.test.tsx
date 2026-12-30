import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { Senses } from '@/features/exercises/senses';
import { createI18n } from '@/lib/i18n';

let mockInView = true;
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => (mockInView ? 'moving' : 'paused'),
  useInView: () => mockInView,
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const exercise = () => (
  <I18nextProvider i18n={english}>
    <Senses />
  </I18nextProvider>
);
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  mockInView = true;
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
});

const title = () => String(screen.getByRole('header').props.accessibilityLabel);
const rings = () => screen.queryAllByRole('button', { name: /^Ring/ });
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

async function touchAll() {
  for (const ring of rings()) await fireEvent.press(ring);
}

const TITLES = [
  '5 things you can see',
  '4 things you can touch',
  '3 sounds you can hear',
  '2 things you can smell',
  '1 taste in your mouth',
];

it('goes through the five senses, a ring for each thing, then starts again', async () => {
  await render(exercise());
  for (const [index, sense] of TITLES.entries()) {
    expect(title()).toBe(sense);
    expect(rings()).toHaveLength(5 - index);
    await touchAll();
    // The time to see the last one.
    await pass(700);
    expect(title()).toBe(sense);
    await pass(100);
  }
  expect(title()).toBe('You are here.');
  expect(rings()).toHaveLength(0);
  await press('Start again');
  expect(title()).toBe(TITLES[0]);
  expect(rings().every((ring) => ring.props.accessibilityState?.selected === false)).toBe(true);
});

it('says which rings were touched, in any order, and keeps them so', async () => {
  await render(exercise());
  await press('Ring 4 of 5');
  await press('Ring 2 of 5');
  await press('Ring 2 of 5');
  expect(rings().map((ring) => ring.props.accessibilityState?.selected)).toEqual([
    false,
    true,
    false,
    true,
    false,
  ]);
  await pass(60_000);
  expect(title()).toBe(TITLES[0]);
});

it('lights both rings of two taps that come before anything is drawn', async () => {
  await render(exercise());
  const [first, second] = rings();
  if (first === undefined || second === undefined) throw new Error('No rings.');
  await act(async () => {
    await Promise.all([fireEvent.press(first), fireEvent.press(second)]);
  });
  const lit = rings().filter((ring) => ring.props.accessibilityState?.selected === true);
  expect(lit).toHaveLength(2);
});

it('skips a sense, whatever was touched', async () => {
  await render(exercise());
  await press('Ring 1 of 5');
  for (const sense of TITLES.slice(1)) {
    await press('Skip');
    expect(title()).toBe(sense);
  }
  await press('Skip');
  expect(title()).toBe('You are here.');
});

it('waits for the screen to be seen before the next sense', async () => {
  const { rerender } = await render(exercise());
  await touchAll();
  mockInView = false;
  await rerender(exercise());
  await pass(10_000);
  expect(title()).toBe(TITLES[0]);
  mockInView = true;
  await rerender(exercise());
  await pass(800);
  expect(title()).toBe(TITLES[1]);
});
