import { render, screen } from '@testing-library/react-native';
import { StyleSheet, Text, View } from 'react-native';

import type { ThemeName } from '@/ui/palettes';
import { makeStyles, ThemeProvider, useTheme } from '@/ui/theme-context';

// A second theme, and colors that tell the two apart.
jest.mock('@/ui/palettes', () => {
  const { seal, themes, violet } =
    jest.requireActual<typeof import('@/ui/palettes')>('@/ui/palettes');
  const { dark } = themes;
  const colors = { ...dark.colors, text: 'white', background: 'navy' };
  const otherColors = { ...dark.colors, text: 'black', background: 'yellow' };
  return {
    seal,
    violet,
    themes: { dark: { ...dark, colors }, other: { ...dark, dark: false, colors: otherColors } },
  };
});
const other = 'other' as ThemeName;

const build = jest.fn(({ colors }: ReturnType<typeof useTheme>) => ({
  label: { color: colors.text },
}));
const useStyles = makeStyles(build);

function Label({ name }: { name: string }) {
  const { colors } = useTheme();
  return (
    <View testID={`${name} view`} style={{ backgroundColor: colors.background }}>
      <Text testID={name} style={useStyles().label}>
        {name}
      </Text>
    </View>
  );
}

const styleOf = (name: string) => screen.getByTestId(name).props.style as object;

it('gives a real theme to what renders outside a provider', async () => {
  await render(<Label name="outside" />);

  expect(styleOf('outside')).toEqual({ color: 'white' });
  expect(styleOf('outside view')).toEqual({ backgroundColor: 'navy' });
});

it('gives the nearest theme, so a screen can keep its own', async () => {
  await render(
    <ThemeProvider name={other}>
      <Label name="app" />
      <ThemeProvider name="dark">
        <Label name="screen" />
      </ThemeProvider>
    </ThemeProvider>,
  );

  expect(styleOf('app')).toEqual({ color: 'black' });
  expect(styleOf('app view')).toEqual({ backgroundColor: 'yellow' });
  expect(styleOf('screen')).toEqual({ color: 'white' });
  expect(styleOf('screen view')).toEqual({ backgroundColor: 'navy' });
});

it('follows the theme, and builds the style sheet of each theme once', async () => {
  build.mockClear();
  const create = jest.spyOn(StyleSheet, 'create');
  const useOwnStyles = makeStyles(build);
  function Own() {
    return <Text testID="own" style={useOwnStyles().label} />;
  }
  const app = (name: ThemeName) => (
    <ThemeProvider name={name}>
      <Own />
    </ThemeProvider>
  );

  await render(app('dark'));
  const first = styleOf('own');
  await screen.rerender(app(other));
  expect(styleOf('own')).toEqual({ color: 'black' });
  await screen.rerender(app('dark'));

  expect(styleOf('own')).toBe(first);
  expect(build).toHaveBeenCalledTimes(2);
  expect(create).toHaveBeenCalledTimes(2);
  create.mockRestore();
});
