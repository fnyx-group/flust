import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { newPuzzle, PUZZLE_SIZES, type Puzzle as PuzzleState } from '@/domain/wave-puzzle';
import { Puzzle } from '@/features/exercises/puzzle';
import type { Motion } from '@/features/shared/use-motion';
import { createI18n } from '@/lib/i18n';
import { fakePlaces } from '@test/fakes/fake-places';
import { randomFrom, solve } from '@test/solve-puzzle';

let mockMotion: Motion = 'moving';
jest.mock('@/features/shared/use-motion', () => ({
  useMotion: () => mockMotion,
  useInView: () => mockMotion !== 'paused',
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

// The puzzles that the screen makes, from the same chance.
let same: () => number;
let heard: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers();
  mockMotion = 'moving';
  jest.spyOn(Math, 'random').mockImplementation(randomFrom(3));
  same = randomFrom(3);
  heard = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockReturnValue();
});
afterEach(async () => {
  await pass(0);
  Dimensions.set(initial);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function open(width = 360, room = 340) {
  const window = { width, height: 780, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
  await render(
    <I18nextProvider i18n={english}>
      <Puzzle />
    </I18nextProvider>,
  );
  await fireEvent(screen.getByTestId('puzzle-room'), 'layout', {
    nativeEvent: { layout: { height: room } },
  });
  await pass(1_000);
}

const tiles = () => screen.getAllByRole('button', { name: /^Row/ });
const labels = () => tiles().map((tile) => String(tile.props.accessibilityLabel));
const sizeOf = () => StyleSheet.flatten<ViewStyle>(tiles()[0]?.props.style as ViewStyle) ?? {};
const another = () => screen.queryByRole('button', { name: 'Another one' });

async function finish(puzzle: PuzzleState) {
  const turns = solve(puzzle) ?? [];
  for (const [index, times] of turns.entries()) {
    for (let turn = 0; turn < times; turn += 1) {
      const tile = tiles()[index];
      if (tile !== undefined) await fireEvent.press(tile);
    }
  }
}

it('says where each piece is, its open sides, and whether it is joined', async () => {
  await open();
  expect(tiles()).toHaveLength(12);
  for (const label of labels()) {
    expect(label).toMatch(/^Row [1-4], column [1-3], open .+ and .+, (not )?joined$/);
  }
  const { entry, exit, columns } = newPuzzle(PUZZLE_SIZES[0], same);
  const row = (tile: number) => Math.floor(tile / columns) + 1;
  expect(
    screen.getByLabelText(
      `Turn the pieces until there is only one wave. The wave comes in on the left, row ${row(entry)}, and goes out on the right, row ${row(exit)}.`,
    ),
  ).toBeOnTheScreen();
});

it('turns a piece at each tap, tells it, and never ends by itself', async () => {
  await open();
  const [first] = tiles();
  if (first === undefined) throw new Error('No piece.');
  const before = labels();
  await fireEvent.press(first);
  const after = labels();
  expect(after[0]).not.toBe(before[0]);
  expect(after[0]).toContain(String(heard.mock.calls.at(-1)?.[0]));
  expect(another()).toBeNull();
});

it('turns both pieces of two taps that come before anything is drawn', async () => {
  await open();
  const [first, second] = tiles();
  if (first === undefined || second === undefined) throw new Error('No pieces.');
  const before = labels();
  await act(async () => {
    await Promise.all([fireEvent.press(first), fireEvent.press(second)]);
  });
  const sides = (label = '') => label.replace(/, (not )?joined$/, '');
  expect(sides(labels()[0])).not.toBe(sides(before[0]));
  expect(sides(labels()[1])).not.toBe(sides(before[1]));
});

it('tells the new one, and shows it from its top', async () => {
  const { scrollTo } = fakePlaces({ y: 0, height: 0 });
  await open();
  await finish(newPuzzle(PUZZLE_SIZES[0], same));
  expect(scrollTo).not.toHaveBeenCalled();
  const next = another();
  if (next === null) throw new Error('No way to another one.');
  await fireEvent.press(next);
  const { columns, rows, entry, exit } = newPuzzle(PUZZLE_SIZES[1], same);
  const row = (tile: number) => Math.floor(tile / columns) + 1;
  expect(heard).toHaveBeenLastCalledWith(
    `A new puzzle, ${rows} rows and ${columns} columns. The wave comes in on the left, row ${row(entry)}, and goes out on the right, row ${row(exit)}.`,
    { queue: true },
  );
  expect(scrollTo.mock.calls).toEqual([[{ y: 0, animated: false }]]);
});

it('can be finished, then gives a larger one, up to the largest', async () => {
  await open(390, 420);
  for (const size of [...PUZZLE_SIZES, PUZZLE_SIZES[2]]) {
    const puzzle = newPuzzle(size, same);
    expect(tiles()).toHaveLength(size.columns * size.rows);
    expect(screen.queryByText("It's all joined.")).toBeNull();
    await finish(puzzle);
    expect(screen.getByText("It's all joined.")).toBeOnTheScreen();
    expect(heard).toHaveBeenLastCalledWith("It's all joined.", { queue: true });
    expect(labels().every((label) => label.endsWith(', joined'))).toBe(true);
    // Done, it stays as it is.
    expect(tiles().every((tile) => tile.props.accessibilityState?.disabled === true)).toBe(true);
    await pass(5_000);
    const next = another();
    if (next === null) throw new Error('No way to another one.');
    await fireEvent.press(next);
  }
});

it.each([
  [320, 200],
  [360, 340],
  [390, 420],
])('has pieces that a finger can touch and that fit, %s points wide', async (width, room) => {
  await open(width, room);
  for (const size of PUZZLE_SIZES) {
    const { width: side, height } = sizeOf();
    expect(side).toBe(height);
    expect(Number(side)).toBeGreaterThanOrEqual(48);
    expect(Number(side) * size.columns).toBeLessThanOrEqual(width - 40);
    await finish(newPuzzle(size, same));
    await pass(5_000);
    const next = another();
    if (next !== null) await fireEvent.press(next);
  }
});

it.each(['still', 'paused'] as const)(
  'is the same game when nothing moves (%s)',
  async (motion) => {
    mockMotion = motion;
    await open();
    await finish(newPuzzle(PUZZLE_SIZES[0], same));
    await pass(0);
    expect(screen.getByText("It's all joined.")).toBeOnTheScreen();
    expect(another()).toBeOnTheScreen();
  },
);
