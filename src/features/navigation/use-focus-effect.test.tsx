import { Stack } from 'expo-router';
import { act, renderRouter } from 'expo-router/testing-library';
import { useCallback, useEffect, useState } from 'react';

import { useFocusEffect } from '@/features/navigation/use-focus-effect';
import { useRouter } from '@/features/navigation/use-router';

// A stack whose guard replaces the first screen with home, as the end of the onboarding does.

let calls: string[] = [];
let start: (started: boolean) => void;
let name: (value: string) => void;
let cover: () => void;
let uncover: () => void;

function Layout() {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    start = setStarted;
  }, []);
  return (
    <Stack>
      <Stack.Protected guard={started} redirectTo={{ name: 'welcome' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="over" />
      </Stack.Protected>
      <Stack.Protected guard={!started}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
    </Stack>
  );
}

function Home() {
  const [value, setValue] = useState('home');
  const router = useRouter();
  useEffect(() => {
    name = setValue;
    cover = () => router.push('/over');
  }, [router]);
  useFocusEffect(
    useCallback(() => {
      calls.push(`${value} in front`);
      return () => void calls.push(`${value} left`);
    }, [value]),
  );
  return null;
}

function Over() {
  const router = useRouter();
  useEffect(() => {
    uncover = () => router.back();
  }, [router]);
  return null;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(1_000));

async function during(task: () => unknown): Promise<string[]> {
  calls = [];
  await act(async () => void task());
  await settle();
  return calls;
}

beforeEach(async () => {
  jest.useFakeTimers();
  await renderRouter({ _layout: Layout, index: Home, over: Over, welcome: () => null });
  await settle();
});
afterEach(() => jest.useRealTimers());

it('runs once on a screen that a change of guard puts in front, and ends with it', async () => {
  expect(await during(() => start(true))).toEqual(['home in front']);
  expect(await during(() => start(false))).toEqual(['home left']);
  expect(await during(() => start(true))).toEqual(['home in front']);
});

it('ends under another screen, and runs again on return', async () => {
  await during(() => start(true));
  expect(await during(() => cover())).toEqual(['home left']);
  expect(await during(() => name('renamed'))).toEqual([]);
  expect(await during(() => uncover())).toEqual(['renamed in front']);
});

it('runs again for another callback', async () => {
  await during(() => start(true));
  expect(await during(() => name('renamed'))).toEqual(['home left', 'renamed in front']);
});
