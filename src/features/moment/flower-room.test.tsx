import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, Text } from 'react-native';

import { leastFlower, reachOf } from '@/features/emergency/breathing-drawing';
import { FlowerRoom } from '@/features/moment/flower-room';

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

async function sizeIn(width: number, room: number, opensTo = 1, fontScale = 1): Promise<number> {
  const window = { width, height: 780, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  await render(<FlowerRoom opensTo={opensTo}>{(size) => <Text>{size}</Text>}</FlowerRoom>);
  expect(screen.queryByText(/./)).toBeNull();
  await fireEvent(screen.getByTestId('flower-room'), 'layout', {
    nativeEvent: { layout: { height: room } },
  });
  const size = Number(screen.getByText(/./).props.children);
  await screen.unmount();
  return size;
}

it.each([1, 0.92])('fills the width or the height that is left, opening to %s', async (opensTo) => {
  const across = 2 * reachOf(opensTo);
  expect((await sizeIn(390, 500, opensTo)) * across).toBeCloseTo(350, -1);
  expect((await sizeIn(390, 300, opensTo)) * across).toBeCloseTo(300, -1);
  expect((await sizeIn(390, 500, opensTo)) * across).toBeLessThanOrEqual(350);
});

it.each([1, 1.3, 1.5, 2])('keeps room for the words on a low screen at %s', async (fontScale) => {
  const least = leastFlower(Math.min(1.5, fontScale));
  expect(await sizeIn(320, 100, 1, fontScale)).toBe(least);
  // Its petals stay on the screen.
  expect(2 * reachOf(1) * least).toBeLessThan(280);
});

it('stops growing on a tablet', async () => {
  expect(await sizeIn(900, 900)).toBe(440);
});
