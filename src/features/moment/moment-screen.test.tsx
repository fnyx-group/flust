import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import { closedShare, outerSize } from '@/features/emergency/breathing-drawing';
import { MomentScreen } from '@/features/moment/moment-screen';
import type { Motion } from '@/features/shared/use-motion';

let mockMotion: Motion;
jest.mock('@/features/shared/use-motion', () => ({ useMotion: () => mockMotion }));
jest.mock('@/features/lock/lock-context', () => ({ useLock: () => ({ locked: false }) }));
jest.mock('@/features/navigation/use-router', () => ({ useRouter: () => ({}) }));
jest.mock('@/features/navigation/use-go-back', () => ({ useGoBack: () => () => undefined }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

beforeEach(() => void jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function open(motion: Motion) {
  mockMotion = motion;
  await render(<MomentScreen />);
  await fireEvent(screen.getByTestId('flower-room'), 'layout', {
    nativeEvent: { layout: { height: 360 } },
  });
  await act(async () => jest.advanceTimersByTimeAsync(1_000));
}

// The two images of the flower, the open one first.
const images = () =>
  screen
    .getByRole('button', { name: 'moment.breathe' })
    .queryAll((node) => node.props.style !== undefined)
    .map((node) => StyleSheet.flatten<ViewStyle>(node.props.style as ViewStyle) ?? {})
    .filter(({ transform }) => Array.isArray(transform));

it.each(['still', 'unknown'] as const)(
  'shows a flower most of the way open while it may not move: %s',
  async (motion) => {
    await open(motion);
    const [below, over] = images();
    const { scale = NaN } = Object.assign({}, ...(below?.transform as object[])) as {
      scale?: number;
    };
    expect(scale * outerSize(1)).toBeCloseTo(outerSize(0.8), 1);
    expect(over?.opacity).toBeCloseTo(closedShare(0.8), 1);
  },
);

it('shows its button in the middle of the flower, and hides from screen readers what repeats it', async () => {
  await open('still');
  expect(screen.getByRole('button', { name: 'moment.breathe' })).toHaveTextContent(
    'moment.breathe',
  );
  expect(screen.queryByText('moment.start')).toBeNull();
  expect(screen.getByText('moment.start', { includeHiddenElements: true })).toBeOnTheScreen();
});

it('fades as one drawing while it is pressed, so that the petals never show through its heart', async () => {
  await open('still');
  expect(screen.getByRole('button', { name: 'moment.breathe' }).props).toMatchObject({
    needsOffscreenAlphaCompositing: true,
  });
});
