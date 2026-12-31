import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { ReadsScreen } from '@/features/reads/reads-screen';
import type { Motion } from '@/features/shared/use-motion';
import { backVeils } from '@test/moving-veils';

// The waves of the whole screen, which test/short-reads.test.tsx cannot see move: the router's test
// library stops every animation.

let mockMotion: Motion;
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('@/features/lock/lock-context', () => ({ useLock: () => ({ locked: false }) }));
jest.mock('@/features/navigation/use-go-back', () => ({ useGoBack: () => () => undefined }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('react-native-svg', () =>
  jest
    .requireActual<typeof import('@test/moving-veils')>('@test/moving-veils')
    .svgWithMovingVeils(),
);

const WIDTH = 390;
const pass = (seconds: number) => act(async () => jest.advanceTimersByTimeAsync(seconds * 1_000));
const laidOut = (height: number) => ({
  nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height } },
});

async function open(motion: Motion) {
  mockMotion = motion;
  await render(<ReadsScreen />);
  await fireEvent(screen.getByTestId('reads'), 'layout', laidOut(600));
  for (const wave of screen.getAllByTestId(/^read-wave-/, { includeHiddenElements: true })) {
    await fireEvent(wave, 'layout', laidOut(236));
  }
}
async function swipeTo(page: number) {
  await fireEvent.scroll(screen.getByTestId('reads'), {
    nativeEvent: { contentOffset: { x: page * WIDTH, y: 0 } },
  });
}

// The pages whose wave changes within three seconds.
async function moving(): Promise<number[]> {
  const before = backVeils();
  expect(before).toHaveLength(4);
  await pass(3);
  return backVeils().flatMap((veil, page) => (veil === before[page] ? [] : [page]));
}

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
beforeEach(() => {
  jest.useFakeTimers();
  const window = { width: WIDTH, height: 844, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
});
afterEach(async () => {
  await pass(0);
  Dimensions.set(initial);
  jest.useRealTimers();
});

it('moves the wave of the text in view, and no other', async () => {
  await open('moving');
  for (const page of [0, 1, 2, 3, 1]) {
    await swipeTo(page);
    await pass(0.1);
    expect(await moving()).toEqual([page]);
  }
});

it.each<Motion>(['still', 'paused'])('moves no wave while %s', async (motion) => {
  await open(motion);
  expect(await moving()).toEqual([]);
  await swipeTo(2);
  expect(await moving()).toEqual([]);
});
