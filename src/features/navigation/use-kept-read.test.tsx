import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { err, ok, type Result } from '@/domain/result';
import { useKeptRead } from '@/features/navigation/use-kept-read';
import { useRouter } from '@/features/navigation/use-router';

type Read = Result<number, 'storage-failed'>;

// The reads asked for, each answered by the test, and what the screen showed, in order.
const reads: ((read: Read) => void)[] = [];
const shown: string[] = [];
const read = () => new Promise<Read>((resolve) => void reads.push(resolve));

function Reader() {
  const { state, update, retry } = useKeptRead(read);
  const router = useRouter();
  const text =
    state.status === 'ready'
      ? `value ${state.value}${state.refreshFailures > 0 ? `, maybe old ${state.refreshFailures}` : ''}`
      : state.status;
  if (shown.at(-1) !== text) shown.push(text);
  return (
    <>
      <Text>{text}</Text>
      <Text onPress={retry}>Retry</Text>
      <Text onPress={() => update((value) => value + 10)}>Change</Text>
      <Text onPress={() => router.push('/over')}>Leave</Text>
    </>
  );
}

function Over() {
  const router = useRouter();
  return <Text onPress={() => router.back()}>Come back</Text>;
}

async function press(text: string) {
  await fireEvent.press(screen.getByText(text));
  await act(async () => jest.advanceTimersByTimeAsync(500));
}

const answer = (index: number, result: Read) => act(async () => reads[index]?.(result));
const failed = err('storage-failed' as const);

async function leaveAndComeBack() {
  await press('Leave');
  expect(screen).toHavePathname('/over');
  await press('Come back');
  expect(screen).toHavePathname('/');
}

beforeEach(async () => {
  jest.useFakeTimers();
  reads.length = 0;
  shown.length = 0;
  await renderRouter({ _layout: () => <Stack />, index: Reader, over: Over }, { initialUrl: '/' });
  await act(async () => jest.advanceTimersByTimeAsync(500));
});
afterEach(() => jest.useRealTimers());

it('reads again when the screen comes back, with the last value meanwhile', async () => {
  await answer(0, ok(1));
  await leaveAndComeBack();
  await answer(1, ok(2));
  expect(shown).toEqual(['loading', 'value 1', 'value 2']);
});

it('says that a first read failed, and waits again when asked to retry', async () => {
  await answer(0, failed);
  await press('Retry');
  await answer(1, ok(1));
  expect(shown).toEqual(['loading', 'failed', 'loading', 'value 1']);
});

it('keeps the value when reading again fails, says it may be old, and retries without hiding it', async () => {
  await answer(0, ok(1));
  await leaveAndComeBack();
  await answer(1, failed);
  await press('Retry');
  await answer(2, failed);
  await press('Retry');
  await answer(3, ok(2));
  expect(shown).toEqual([
    'loading',
    'value 1',
    'value 1, maybe old 1',
    'value 1, maybe old 2',
    'value 2',
  ]);
});

it('changes the value on screen, which may still be old', async () => {
  await press('Change');
  await answer(0, ok(1));
  await leaveAndComeBack();
  await answer(1, failed);
  await press('Change');
  expect(shown).toEqual(['loading', 'value 1', 'value 1, maybe old 1', 'value 11, maybe old 1']);
});

it('takes the latest read only, whatever order they end in', async () => {
  await leaveAndComeBack();
  await answer(1, ok(2));
  await answer(0, ok(1));
  expect(shown).toEqual(['loading', 'value 2']);
});
