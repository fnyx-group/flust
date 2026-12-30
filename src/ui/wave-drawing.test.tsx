import { render, screen } from '@testing-library/react-native';
import { PixelRatio, StyleSheet, type ViewStyle } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';

import { WaveDrawing } from '@/ui/wave-drawing';
import { WAVE_UNIT, WAVE_WIDTH } from '@/ui/wave-path';
import { veilNames } from '@/ui/wave-shade';

const PATHS: readonly string[] = veilNames.map((_, veil) => `M0 ${veil}L39000 ${veil}Z`);

function Still({ width, height }: { width: number; height: number }) {
  return <WaveDrawing paths={useSharedValue(PATHS)} width={width} height={height} />;
}

type Props = Record<string, unknown>;
const all = (type: string) =>
  screen.container.queryAll((node) => node.type === type).map(({ props }) => props as Props);

afterEach(() => jest.restoreAllMocks());

it('fills each veil with a gradient of its own that shows, from the back to the front', async () => {
  await render(<Still width={360} height={90} />);
  const gradients = new Map(all('RNSVGLinearGradient').map((props) => [props.name, props]));
  const veils = all('RNSVGPath');
  expect(veils.map(({ d }) => d)).toEqual(PATHS);
  expect(veils.map(({ fill }) => (fill as { brushRef?: string }).brushRef)).toEqual([...veilNames]);
  for (const name of veilNames) {
    const { x1, y1, x2, y2, gradientUnits, gradient } = gradients.get(name) ?? {};
    // From one side of the drawing to the other, in its own units.
    expect({ x1, y1, x2, y2, gradientUnits }).toEqual({
      x1: 0,
      y1: 0,
      x2: WAVE_WIDTH * WAVE_UNIT,
      y2: 0,
      gradientUnits: 1,
    });
    // Its stops are places and colors by turns, the opacity in the first byte.
    const stops = gradient as number[];
    expect(stops).toHaveLength(26);
    for (let stop = 1; stop < stops.length; stop += 2) {
      expect((stops[stop] ?? 0) >>> 24).toBeGreaterThan(0.2 * 255);
    }
  }
});

// Two points more on each side, which the screen cuts.
const PAST_EDGE = 2;

it.each([
  [1, 360, 90],
  [3, 320, 86],
  [3, 390, 234],
])('has its whole drawing in its size, %d pixels per point', async (ratio, width, height) => {
  jest.spyOn(PixelRatio, 'get').mockReturnValue(ratio);
  await render(<Still width={width} height={height} />);
  const [svg = {}] = all('RNSVGSvgView');
  const { minX, minY, vbWidth, vbHeight, bbWidth, bbHeight } = svg as Record<string, number>;
  const point = (WAVE_WIDTH * WAVE_UNIT) / width;
  const wide = width + 2 * PAST_EDGE;
  expect(minX).toBeCloseTo(-PAST_EDGE * point);
  expect(minY).toBe(0);
  expect(vbWidth).toBeCloseTo(wide * point);
  // The same shape as the size on screen, or the drawing would be smaller than its room.
  expect((vbHeight ?? NaN) / (vbWidth ?? NaN)).toBeCloseTo(height / wide);
  const share = Math.min(1, 2 / ratio);
  expect(bbWidth).toBeCloseTo(wide * share);
  expect(bbHeight).toBeCloseTo(height * share);
  // What is drawn smaller is made larger by as much, from the same corner.
  const image = all('View')
    .map(({ style }) => StyleSheet.flatten(style as ViewStyle))
    .find((style) => style?.transform !== undefined);
  expect(image?.transform).toEqual([{ scale: 1 / share }]);
  expect(image?.transformOrigin).toBe('top left');
  expect(image?.left).toBe(-PAST_EDGE);
});
