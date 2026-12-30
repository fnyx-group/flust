import { act, render, renderHook, screen } from '@testing-library/react-native';
import { Animated, processColor, StyleSheet, type ViewStyle } from 'react-native';

import { closedShare, outerSize, outerTurn } from '@/features/emergency/breathing-drawing';
import { FullPetals } from '@/features/emergency/full-petals';
import { ThemeProvider, useTheme } from '@/ui/theme-context';

async function draw(at: number) {
  const open = new Animated.Value(at);
  await render(
    <ThemeProvider name="dark">
      <FullPetals size={300} open={open} />
    </ThemeProvider>,
  );
  return { become: (value: number) => act(async () => open.setValue(value)) };
}

type Fill = { fill: { payload: unknown }; matrix: readonly number[] };

// The two images, the one under first, with what the system draws in each, in order.
const images = () =>
  screen.container
    .queryAll(({ props }) => {
      const style = StyleSheet.flatten<ViewStyle>(props.style as ViewStyle);
      return Array.isArray(style?.transform);
    })
    .map((node) => {
      const { transform, opacity = 1 } =
        StyleSheet.flatten<ViewStyle>(node.props.style as ViewStyle) ?? {};
      const { rotate, scale } = Object.assign({}, ...(transform as object[])) as {
        rotate: string;
        scale: number;
      };
      const drawn = node.queryAll(({ type }) => type === 'RNSVGUse');
      return {
        opacity,
        scale,
        turn: (parseFloat(rotate) * Math.PI) / 180,
        fills: drawn.map(({ props }) => props as unknown as Fill),
      };
    });

const sizeOf = ({ matrix: [a = NaN, b = NaN] }: Fill) => Math.hypot(a, b);

it('fills the open flower, then the closed one over it, from the dark edge to the light heart', async () => {
  const { result } = await renderHook(useTheme, {
    wrapper: ({ children }) => <ThemeProvider name="dark">{children}</ThemeProvider>,
  });
  const { breath, breathEdge } = result.current.colors;
  await draw(0);
  const drawn = images();
  expect(drawn.map(({ fills }) => fills.length)).toEqual([36, 24]);
  for (const [index, { fills }] of drawn.entries()) {
    expect(fills[0]?.fill.payload).toBe(processColor(breathEdge));
    expect(fills.at(-1)?.fill.payload).toBe(processColor(breath));
    // Each fill hides the middle of the one before.
    const sizes = fills.map(sizeOf);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(sizes[0]).toBeCloseTo(1);
    // The heart of the petals has the same size in both, so its share of each image tells them apart.
    expect(sizes.at(-1)).toBeCloseTo(0.62 / outerSize(index === 0 ? 1 : 0));
  }
});

it('turns, resizes and blends the two as the flower opens', async () => {
  const { become } = await draw(0);
  for (const open of [0, 0.5, 1]) {
    await become(open);
    const [below, over] = images();
    expect(below?.opacity).toBe(1);
    expect(over?.opacity).toBeCloseTo(closedShare(open));
    for (const image of [below, over]) expect(image?.turn).toBeCloseTo(outerTurn(open), 4);
    // Each one has its own size when it shows alone.
    expect(below?.scale).toBeCloseTo(outerSize(open) / outerSize(1), 1);
    expect(over?.scale).toBeCloseTo(outerSize(open) / outerSize(0), 1);
  }
  expect(outerTurn(1) - outerTurn(0)).toBeGreaterThan(0.2);
});
