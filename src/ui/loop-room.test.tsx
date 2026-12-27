import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Animated, StyleSheet, type ViewStyle } from 'react-native';

import { JOURNAL_LOOP, WELCOME_LOOP } from '@/ui/loop';
import { LEAST_LOOP, LoopRoom } from '@/ui/loop-room';

// The side of the drawing in a room of this height, or null without a drawing.
async function drawnIn(height: number, width = 350): Promise<number | null> {
  await render(<LoopRoom loop={JOURNAL_LOOP} color="black" size={178} />);
  await fireEvent(screen.root!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });
  const drawn = /"bbWidth":"?(\d+)/.exec(JSON.stringify(screen.toJSON()));
  return drawn === null ? null : Number(drawn[1]);
}

it('is as large as its size when there is room', async () => {
  expect(await drawnIn(400)).toBe(178);
});

it('gets smaller with the room that the texts leave it', async () => {
  expect(await drawnIn(150)).toBe(150);
  expect(await drawnIn(400, 160)).toBe(160);
});

it('goes away rather than turn into a flat shape', async () => {
  expect(await drawnIn(LEAST_LOOP)).toBe(LEAST_LOOP);
  expect(await drawnIn(LEAST_LOOP - 1)).toBeNull();
});

// The turn and the size of the drawing, or null when nothing can move it.
function movement() {
  const [drawing] = screen.container.queryAll((node) => {
    const style = StyleSheet.flatten<ViewStyle>(node.props.style);
    return Array.isArray(style?.transform);
  });
  const { transform } = StyleSheet.flatten<ViewStyle>(drawing?.props.style) ?? {};
  return transform ?? null;
}

const laidOut = { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 400 } } };

it('turns and gets smaller along its phase, and is back as it was after a turn', async () => {
  const turns = new Animated.Value(0);
  const phase = Animated.modulo(turns, 1);
  await render(<LoopRoom loop={WELCOME_LOOP} color="black" size={353} phase={phase} />);
  await fireEvent(screen.root!, 'layout', laidOut);
  const rest = movement();
  expect(rest).toEqual([{ rotate: '0deg' }, { scale: 1 }]);
  await act(async () => turns.setValue(0.25));
  expect(movement()).toEqual([{ rotate: '8deg' }, { scale: expect.closeTo(0.97) }]);
  await act(async () => turns.setValue(0.5));
  expect(movement()).toEqual([{ rotate: '0deg' }, { scale: expect.closeTo(0.94) }]);
  await act(async () => turns.setValue(2));
  expect(movement()).toEqual(rest);
});

it('is still without a phase', async () => {
  await render(<LoopRoom loop={JOURNAL_LOOP} color="black" size={178} />);
  await fireEvent(screen.root!, 'layout', laidOut);
  expect(movement()).toBeNull();
});
