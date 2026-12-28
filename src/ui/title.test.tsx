import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type TextStyle } from 'react-native';

import { typography } from './theme';
import { Title } from './title';

function phone(width: number, fontScale: number) {
  const window = { width, height: 640, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

const styleOf = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style as TextStyle) as Record<string, number>;

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

it('is one heading for a screen reader, and never cuts a word after its hyphen', async () => {
  phone(390, 1);
  await render(<Title type="screenTitle">{'Quand est-ce le plus dur\u202f?'}</Title>);
  const title = screen.getByRole('header');
  expect(title.props.accessibilityLabel).toBe('Quand est-ce le plus dur\u202f?');
  expect(title).toHaveTextContent('Quand est\u2011ce le plus dur\u202f?', {
    normalizer: (text) => text,
  });
});

it('grows its size, its line and its letter spacing together, up to its cap', async () => {
  phone(390, 2);
  await render(<Title type="screenTitle">Journal</Title>);
  const { fontSize, lineHeight, letterSpacing } = styleOf('Journal');
  expect(fontSize).toBeCloseTo(54.4);
  expect(lineHeight).toBeCloseTo(42 * 1.6);
  expect(letterSpacing).toBeCloseTo(typography.screenTitle.letterSpacing * 1.6);
  expect(screen.getByText('Journal').props.allowFontScaling).toBe(false);
});

it('lets the title of a sheet follow the text size, up to the largest screen title', async () => {
  phone(390, 2);
  const { rerender } = await render(<Title type="heading">Langue</Title>);
  expect(styleOf('Langue').fontSize).toBeCloseTo(48);
  phone(390, 3.1);
  await rerender(<Title type="heading">Langue</Title>);
  expect(styleOf('Langue').fontSize).toBeCloseTo(54.4);
});
