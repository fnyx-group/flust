import { Stack } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect } from 'react';
import { Text } from 'react-native';

import { useRouter } from '@/features/navigation/use-router';

let first: ReturnType<typeof useRouter>;
let second: ReturnType<typeof useRouter>;

function First() {
  const router = useRouter();
  useEffect(() => {
    first = router;
  });
  return <Text>First</Text>;
}
function Second() {
  const router = useRouter();
  useEffect(() => {
    second = router;
  });
  return <Text>Second</Text>;
}

const settle = (ms = 1_000) => act(async () => jest.advanceTimersByTimeAsync(ms));

beforeEach(async () => {
  jest.useFakeTimers();
  await renderRouter({ _layout: () => <Stack />, index: First, second: Second, third: () => null });
  await settle();
});
afterEach(() => jest.useRealTimers());

const goBack = async () => {
  await act(async () => second.back());
  await settle();
};

it('opens a screen once for two taps before anything is drawn, whatever they open', async () => {
  await act(async () => {
    first.push('/second');
    first.push('/third');
  });
  await settle();
  expect(screen).toHavePathname('/second');
  await goBack();
  expect(screen).toHavePathname('/');
});

it('opens nothing from a screen that is under another one', async () => {
  await act(async () => first.push('/second'));
  await settle();
  await act(async () => first.push('/third'));
  await act(async () => first.replace('/third'));
  await settle();
  expect(screen).toHavePathname('/second');
});

it('opens a screen again after a return', async () => {
  await act(async () => first.push('/second'));
  await settle();
  await goBack();
  await act(async () => first.push('/second'));
  await settle();
  expect(screen).toHavePathname('/second');
});

it('replaces a screen once', async () => {
  await act(async () => first.push('/second'));
  await settle();
  await act(async () => {
    second.replace('/third');
    second.replace('/');
  });
  await settle();
  expect(screen).toHavePathname('/third');
});

it('goes back once for two taps, and says so', async () => {
  await act(async () => first.push('/second'));
  await settle();
  await act(async () => {
    expect(second.back()).toBe(true);
    expect(second.back()).toBe(false);
  });
  await settle();
  expect(screen).toHavePathname('/');
});
