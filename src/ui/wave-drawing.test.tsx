import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import { spacing } from '@/ui/theme';
import { StillWave } from '@/ui/wave-drawing';

const { width } = Dimensions.get('window');

function drawn() {
  const svg = screen.container.queryAll(({ type }) => type.startsWith('RNSVGSvgView'))[0];
  const path = screen.container.queryAll(({ type }) => type === 'RNSVGPath')[0];
  const sea = screen.container.queryAll(
    ({ props }) => props.importantForAccessibility === 'no-hide-descendants',
  )[0];
  return {
    width: Number(svg?.props.bbWidth),
    lines: String(path?.props.d).split('M').length - 1,
    sea: StyleSheet.flatten<ViewStyle>(sea?.props.style) ?? {},
  };
}

it.each([0, spacing.screen])(
  'ends at the edges of what holds it, %s from the screen',
  async (inset) => {
    await render(<StillWave height={120} inset={inset} />);
    expect(drawn().width).toBe(width - 2 * inset);
    expect(drawn().sea).toMatchObject({ marginHorizontal: -spacing.screen, overflow: 'hidden' });
  },
);

it('has the lines it is given, or as many as its height can hold', async () => {
  const { rerender } = await render(<StillWave height={72} />);
  expect(drawn().lines).toBe(24);
  await rerender(<StillWave height={72} lines={32} />);
  expect(drawn().lines).toBe(32);
});
