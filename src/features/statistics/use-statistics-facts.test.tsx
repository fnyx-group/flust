import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import type { StatisticsRepository } from '@/data/statistics-repository';
import { err, ok } from '@/domain/result';
import type { StatisticsFacts } from '@/domain/statistics';
import { useRouter } from '@/features/navigation/use-router';
import { useStatisticsFacts } from '@/features/statistics/use-statistics-facts';

type Read = Awaited<ReturnType<StatisticsRepository['read']>>;

// The reads asked for, each answered by the test.
const reads: ((read: Read) => void)[] = [];
const statistics: StatisticsRepository = {
  read: () => new Promise((resolve) => void reads.push(resolve)),
};

// What the hook gives, as text.
function Statistics() {
  const { state, retry } = useStatisticsFacts(statistics);
  const router = useRouter();
  const at = state.status === 'ready' ? state.facts.lapses[0]?.at : null;
  return (
    <>
      <Text>{at === null ? state.status : `facts ${at}`}</Text>
      <Text onPress={retry}>Retry</Text>
      <Text onPress={() => router.push('/lapse')}>Leave</Text>
    </>
  );
}

function Other() {
  const router = useRouter();
  return <Text onPress={() => router.back()}>Come back</Text>;
}

const factsAt = (at: number): StatisticsFacts => ({
  lapses: [{ at, place: null, context: [] }],
  urges: [],
  checkInContexts: [],
});
const settle = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });

async function press(text: string) {
  await fireEvent.press(screen.getByText(text));
  await settle();
}

async function answer(index: number, read: Read) {
  await act(async () => reads[index]?.(read));
}

async function open() {
  reads.length = 0;
  await renderRouter(
    { _layout: () => <Stack />, index: Statistics, lapse: Other },
    { initialUrl: '/' },
  );
  await settle();
}

async function leaveAndComeBack() {
  await press('Leave');
  expect(screen).toHavePathname('/lapse');
  await press('Come back');
  expect(screen).toHavePathname('/');
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('reads the facts again when the screen comes back', async () => {
  await open();
  expect(screen.getByText('loading')).toBeOnTheScreen();
  await answer(0, ok(factsAt(1)));
  expect(screen.getByText('facts 1')).toBeOnTheScreen();

  await leaveAndComeBack();
  expect(reads).toHaveLength(2);
  await answer(1, ok(factsAt(2)));
  expect(screen.getByText('facts 2')).toBeOnTheScreen();
});

it('keeps the facts on screen when reading them again fails', async () => {
  await open();
  await answer(0, ok(factsAt(1)));
  await leaveAndComeBack();
  await answer(1, err('storage-failed'));
  expect(screen.getByText('facts 1')).toBeOnTheScreen();
});

it('says that a first read failed, and reads again when asked', async () => {
  await open();
  await answer(0, err('storage-failed'));
  expect(screen.getByText('failed')).toBeOnTheScreen();

  await press('Retry');
  expect(screen.getByText('loading')).toBeOnTheScreen();
  await answer(1, ok(factsAt(1)));
  expect(screen.getByText('facts 1')).toBeOnTheScreen();
});

it('takes the latest read only, whatever order they end in', async () => {
  await open();
  await leaveAndComeBack();
  await answer(1, ok(factsAt(2)));
  await answer(0, ok(factsAt(1)));
  expect(screen.getByText('facts 2')).toBeOnTheScreen();
});
