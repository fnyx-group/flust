import { renderHook } from '@testing-library/react-native';

import { ThemeProvider, useTheme, type FixedThemeName } from '@/ui/theme-context';
import { veilNames, veilShade } from '@/ui/wave-shade';

async function veilsOn(name: 'light' | FixedThemeName) {
  const { result } = await renderHook(useTheme, {
    wrapper: ({ children }) => <ThemeProvider name={name}>{children}</ThemeProvider>,
  });
  return result.current.veils;
}

describe.each(['light', 'dark', 'violet'] as const)('the shade of the veils, %s', (theme) => {
  it.each(veilNames)('goes through three colors from one side to the other, %s', async (name) => {
    const veils = await veilsOn(theme);
    const stops = veilShade(veils, name);
    const [left, middle, right] = [stops[0], stops[6], stops[12]];
    expect([left, middle, right].map((stop) => stop?.at)).toEqual([0, 0.5, 1]);
    expect([
      [veils.mid, veils.bright, veils.deep],
      [veils.deep, veils.mid, veils.bright],
    ]).toContainEqual([left, middle, right].map((stop) => stop?.color.toUpperCase()));
    const { sides, middle: inside } = veils.opacity;
    expect([left, middle, right].map((stop) => stop?.opacity)).toEqual([sides, inside, sides]);
    expect(stops.map(({ at }) => at)).toEqual([...stops.map(({ at }) => at)].sort((a, b) => a - b));
    for (const { color } of stops) expect(color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it.each(veilNames)('never turns at once, which would show as a crease, %s', async (name) => {
    const reds = veilShade(await veilsOn(theme), name).map(({ color }) =>
      parseInt(color.slice(1, 3), 16),
    );
    const steps = reds.slice(1).map((red, index) => red - (reds[index] ?? NaN));
    steps.slice(1).forEach((step, index) => {
      expect(Math.abs(step - (steps[index] ?? NaN))).toBeLessThan(10);
    });
  });
});
