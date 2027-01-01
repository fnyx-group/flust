import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { useFocusRead } from '@/features/navigation/use-focus-read';
import { useRouter } from '@/features/navigation/use-router';

// The reads asked for, each ended by the test, and the ones that reached the screen.
const reads: ((result: string) => void)[] = [];
const landed: string[] = [];
const read = () => new Promise<string>((resolve) => void reads.push(resolve));
const onRead = (result: string) => void landed.push(result);

function Reader() {
  const again = useFocusRead(read, onRead);
  const router = useRouter();
  return (
    <>
      <Text onPress={again}>Again</Text>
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

const end = (index: number, result: string) => act(async () => reads[index]?.(result));

beforeEach(async () => {
  jest.useFakeTimers();
  reads.length = 0;
  landed.length = 0;
  await renderRouter({ _layout: () => <Stack />, index: Reader, over: Over }, { initialUrl: '/' });
  await act(async () => jest.advanceTimersByTimeAsync(500));
});
afterEach(() => jest.useRealTimers());

it('reads when the screen comes into focus and when asked', async () => {
  await end(0, 'first');
  await press('Again');
  await end(1, 'asked');
  await press('Leave');
  expect(reads).toHaveLength(2);
  await press('Come back');
  await end(2, 'back');
  expect(landed).toEqual(['first', 'asked', 'back']);
});

it('lands the latest read only, whatever order they end in', async () => {
  await press('Again');
  await press('Again');
  await end(2, 'latest');
  await end(0, 'first');
  await end(1, 'second');
  expect(landed).toEqual(['latest']);
});

it.each([
  ['the read of the focus', 0],
  ['a read asked for since', 1],
])('lands nothing of %s once the screen is left', async (_, asked) => {
  for (let count = 0; count < asked; count += 1) await press('Again');
  await press('Leave');
  await end(asked, 'late');
  expect(landed).toEqual([]);

  await press('Come back');
  await end(asked + 1, 'back');
  expect(landed).toEqual(['back']);
});

it('lands nothing once the screen is gone', async () => {
  await press('Again');
  await screen.unmount();
  await end(1, 'late');
  expect(landed).toEqual([]);
});
