import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { I18nextProvider } from 'react-i18next';

import { Surf } from '@/features/exercises/surf';
import type { Motion } from '@/features/shared/use-motion';
import { createI18n } from '@/lib/i18n';
import { InPlace } from '@/ui/in-place';
import { BALL } from '@/ui/ride-veils';
import { WAVE_WIDTH } from '@/ui/wave-path';
import { heightAt, veilsOf } from '@test/drawn-veils';
import { fakePlaces } from '@test/fakes/fake-places';
import { movingVeils } from '@test/moving-veils';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => mockMotion,
  useInView: () => mockMotion !== 'paused',
}));
jest.mock('react-native-svg', () =>
  jest
    .requireActual<typeof import('@test/moving-veils')>('@test/moving-veils')
    .svgWithMovingVeils(),
);
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const exercise = () => (
  <I18nextProvider i18n={english}>
    <GestureHandlerRootView>
      <InPlace opened>
        <Surf />
      </InPlace>
    </GestureHandlerRootView>
  </I18nextProvider>
);
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

let heard: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  mockMotion = 'moving';
  heard = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockReturnValue();
  heard.mockClear();
});
afterEach(async () => {
  await pass(0);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const leave = (height: number) =>
  fireEvent(screen.getByTestId('ride', { includeHiddenElements: true }), 'layout', {
    nativeEvent: { layout: { height } },
  });

async function open() {
  const { rerender } = await render(exercise());
  await leave(200);
  await pass(100);
  return async (motion: Motion) => {
    mockMotion = motion;
    await rerender(exercise());
    await pass(0);
  };
}

const title = () => String(screen.getByRole('header').props.accessibilityLabel);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const number = () =>
  (screen.getByRole('adjustable').props.accessibilityValue as { now: number }).now;

async function choose(wanted: number) {
  while (number() !== wanted) {
    await fireEvent(screen.getByRole('adjustable'), 'accessibilityAction', {
      nativeEvent: { actionName: number() < wanted ? 'increment' : 'decrement' },
    });
  }
}

const SENTENCES = [
  'Let it come, without fighting it.',
  'Where do you feel it in your body?',
  'Breathe with it.',
  'You have nothing else to do.',
  'Stay just above it.',
];

it.each([
  [9, 5, 'From 9 to 5.', 'You measured it yourself.'],
  [6, 6, 'Still 6.', 'You can go again, or try something else.'],
  [4, 8, 'From 4 to 8.', 'It happens. Go again, or talk to someone.'],
])('goes from %s to %s and only says that', async (before, after, result, text) => {
  await open();
  expect(title()).toBe('How strong is the urge?');
  expect(number()).toBe(7);
  await choose(before);
  await press('Ride it');
  expect(title()).toBe(SENTENCES[0]);
  await press("That's enough");
  expect(title()).toBe('And now?');
  // It starts from the first number.
  expect(number()).toBe(before);
  await choose(after);
  await press('See');
  expect(title()).toBe(result);
  expect(screen.getByText(text)).toBeOnTheScreen();
  await press('Go again');
  expect(title()).toBe('How strong is the urge?');
  expect(number()).toBe(after);
});

it('lets the sentences go by, read once each, only while they are seen', async () => {
  const become = await open();
  await press('Ride it');
  for (const sentence of SENTENCES) {
    expect(title()).toBe(sentence);
    await pass(7_000);
  }
  expect(title()).toBe(SENTENCES[0]);
  await pass(7_000);
  expect(title()).toBe(SENTENCES[1]);
  const said = heard.mock.calls.map(([text]) => String(text));
  for (const sentence of SENTENCES) {
    expect(said.filter((text) => text === sentence)).toHaveLength(1);
  }
  await become('paused');
  await pass(60_000);
  expect(title()).toBe(SENTENCES[1]);
});

const ball = () => {
  const { transform } = StyleOf(screen.getByTestId('ball', { includeHiddenElements: true }));
  return transform[0]?.translateX ?? NaN;
};
type Moved = { transform: { translateX?: number; translateY?: number }[] };
function StyleOf(host: ReturnType<typeof screen.getByTestId>): Moved {
  const { jestAnimatedStyle } = host.props as { jestAnimatedStyle: { value: Moved } };
  return jestAnimatedStyle.value;
}
const finger = (event: string, locationX = 0) =>
  fireEvent(screen.getByTestId('ride-touch', { includeHiddenElements: true }), event, {
    nativeEvent: { locationX },
  });

it('has a ball that goes where the finger is, only on the wave of the ride', async () => {
  await open();
  expect(screen.queryByTestId('ball', { includeHiddenElements: true })).toBeNull();
  await press('Ride it');
  await finger('touchStart', 40);
  await pass(1_500);
  const left = ball();
  await finger('touchMove', 200);
  await pass(1_500);
  expect(ball() - left).toBeCloseTo(160, -1);
  await finger('touchEnd');
});

// In points of the drawing, down from its top.
const point = Dimensions.get('window').width / WAVE_WIDTH;
const crest = () => veilsOf(movingVeils(), 12)[0]?.upper ?? [];
function ballPlace() {
  const { transform } = StyleOf(screen.getByTestId('ball', { includeHiddenElements: true }));
  const [x = NaN, y = NaN] = [transform[0]?.translateX, transform[1]?.translateY];
  return { x: (x + BALL / 2) / point, y: (y + BALL / 2) / point };
}

it('keeps the ball on the crest of the wave, whatever its size', async () => {
  await open();
  await press('Ride it');
  for (const height of [200, 130, 260]) {
    await leave(height);
    for (const x of [40, 300]) {
      await finger('touchStart', x * point);
      await pass(1_500);
      const { x: across, y } = ballPlace();
      expect(across).toBeCloseTo(x, 0);
      const away = Math.min(...crest().map((dot) => Math.hypot(dot.x - across, dot.y - y)));
      expect(away * point).toBeGreaterThan(BALL / 2 - 0.5);
      expect(away * point).toBeLessThan(BALL / 2 + 3);
      expect(y).toBeLessThan(heightAt(crest(), across));
      await finger('touchEnd');
    }
  }
});

// Between the highest and the lowest place of the crest over a whole swell.
async function swell() {
  const ys: number[] = [];
  for (let gone = 0; gone < 13; gone += 1) {
    await pass(1_000);
    ys.push(...crest().map(({ y }) => y));
  }
  return Math.max(...ys) - Math.min(...ys);
}

it('has a higher wave for a higher number, and in a higher room', async () => {
  await open();
  const swells: number[] = [];
  for (const wanted of [2, 7, 10]) {
    await choose(wanted);
    // The time to rise to it.
    await pass(3_000);
    swells.push(await swell());
  }
  const [two = NaN, seven = NaN, ten = NaN] = swells;
  expect(seven).toBeGreaterThan(2 * two);
  expect(ten).toBeGreaterThan(1.3 * seven);
  await leave(130);
  await pass(1_000);
  expect(await swell()).toBeLessThan(0.75 * ten);
});

// Five minutes, and the time that the wave takes to slow down.
const RIDE = 5 * 60_000;
const SLOWS = 30_000;

it('stops the wave and the sentences together, five minutes after the last touch', async () => {
  await open();
  await press('Ride it');
  await pass(RIDE - 1_000);
  await finger('touchStart', 40);
  const [moving, sentence] = [movingVeils(), title()];
  // A finger that stays is a touch that goes on.
  await pass(RIDE + 60_000);
  expect(movingVeils()).not.toEqual(moving);
  await finger('touchEnd');
  await pass(RIDE - 1_000);
  const [late, lateSentence] = [movingVeils(), title()];
  await pass(500);
  expect(movingVeils()).not.toEqual(late);
  await pass(500);
  await pass(SLOWS);
  const [stopped, last] = [movingVeils(), title()];
  await pass(60_000);
  expect(movingVeils()).toEqual(stopped);
  expect(title()).toBe(last);
  expect([sentence, lateSentence, last].every((text) => SENTENCES.includes(text))).toBe(true);
  await finger('touchStart', 200);
  await finger('touchEnd');
  await pass(7_000);
  expect(movingVeils()).not.toEqual(stopped);
  expect(title()).not.toBe(last);
});

it('leaves from rest after a pause', async () => {
  const become = await open();
  await press('Ride it');
  await pass(20_000);
  const numbers = () =>
    movingVeils()
      .join(' ')
      .match(/-?[\d.]+/g)
      ?.map(Number) ?? [];
  const moves = async (ms: number) => {
    const from = numbers();
    await pass(ms);
    const to = numbers();
    return from.reduce((sum, number, index) => sum + Math.abs((to[index] ?? NaN) - number), 0);
  };
  const atFullSpeed = await moves(300);
  await become('paused');
  await pass(1_000);
  await become('moving');
  expect(await moves(300)).toBeLessThan(atFullSpeed / 4);
});

it('keeps the room of the highest sentence, so that nothing moves under it', async () => {
  await open();
  const rooms = screen.getAllByTestId('title-room', { includeHiddenElements: true });
  expect(rooms).toHaveLength(SENTENCES.length);
  for (const [index, room] of rooms.entries()) {
    await fireEvent(room, 'layout', {
      nativeEvent: { layout: { height: [58, 116, 29][index] ?? 58 } },
    });
  }
  const room = () => screen.getByRole('header').parent;
  expect(room()).toHaveStyle({ minHeight: 0 });
  await press('Ride it');
  for (const sentence of SENTENCES) {
    expect(title()).toBe(sentence);
    expect(room()).toHaveStyle({ minHeight: 116 });
    await pass(7_000);
  }
});

it('starts each step from its top, and not each sentence', async () => {
  const { scrollTo } = fakePlaces({ y: 0, height: 0 });
  await open();
  expect(scrollTo).not.toHaveBeenCalled();
  await press('Ride it');
  expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);
  await pass(20_000);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  await press("That's enough");
  expect(scrollTo).toHaveBeenCalledTimes(2);
});

it('rests after a minute out of the ride, and wakes for the next step', async () => {
  await open();
  await pass(90_000);
  const resting = movingVeils();
  await pass(60_000);
  expect(movingVeils()).toEqual(resting);
  await press('Ride it');
  await pass(2_000);
  expect(movingVeils()).not.toEqual(resting);
});

it('stops under something else', async () => {
  const become = await open();
  await pass(5_000);
  await become('paused');
  const stopped = movingVeils();
  await pass(30_000);
  expect(movingVeils()).toEqual(stopped);
});

it('has a still wave with Reduce Motion on, whose ball only follows the finger', async () => {
  mockMotion = 'still';
  await open();
  await press('Ride it');
  const still = movingVeils();
  const place = ball();
  await pass(20_000);
  expect(movingVeils()).toEqual(still);
  expect(ball()).toBe(place);
  await finger('touchStart', 40);
  await pass(100);
  expect(ball()).toBeLessThan(place);
  expect(movingVeils()).toEqual(still);
});
