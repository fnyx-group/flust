import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type TextStyle } from 'react-native';

import { fonts, typography } from './theme';
import { Title } from './title';

function phone(width: number, fontScale: number) {
  const window = { width, height: 640, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

const styleOf = (text: string) =>
  StyleSheet.flatten(screen.getByText(text).props.style as TextStyle) as Record<string, number>;

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
afterEach(() => Dimensions.set(initial));

it('is one sentence and one heading for a screen reader', async () => {
  phone(390, 1);
  await render(<Title type="screenTitle">{'Let <i>the wave</i> pass.'}</Title>);
  expect(screen.getByRole('header')).toHaveTextContent('Let the wave pass.', { exact: true });
  expect(screen.getByRole('header')).toHaveAccessibleName('Let the wave pass.');
  expect(JSON.stringify(screen.toJSON())).toContain(fonts.accent);
});

it('draws the narrow space of French punctuation with one that the italic has', async () => {
  phone(390, 1);
  await render(<Title type="screenTitle">{'Comment ça <i>va\u202f?</i>'}</Title>);
  expect(screen.getByRole('header')).toHaveTextContent(/va\u00a0\?$/, {
    normalizer: (text) => text,
  });
});

it('grows its size, its line and its letter spacing together, up to its cap', async () => {
  phone(390, 2);
  await render(<Title type="screenTitle">Journal</Title>);
  const { fontSize, lineHeight, letterSpacing } = styleOf('Journal');
  expect(fontSize).toBeCloseTo(56);
  expect(lineHeight).toBeCloseTo((50 * 4) / 3);
  expect(letterSpacing).toBeCloseTo((typography.screenTitle.letterSpacing * 4) / 3);
  expect(screen.getByText('Journal').props.allowFontScaling).toBe(false);
});

it('lets the title of a sheet follow the text size, up to the largest screen title', async () => {
  phone(390, 2);
  const { rerender } = await render(<Title type="heading">Langue</Title>);
  expect(styleOf('Langue').fontSize).toBeCloseTo(52);
  phone(390, 3.1);
  await rerender(<Title type="heading">Langue</Title>);
  expect(styleOf('Langue').fontSize).toBeCloseTo(56);
});

it('joins a short italic part when drawn, and gives the plain sentence to be read', async () => {
  phone(390, 1);
  await render(<Title type="screenTitle">{'Laisse passer <i>la vague.</i>'}</Title>);
  const title = screen.getByRole('header');
  expect(title).toHaveTextContent('Laisse passer la\u00a0vague.', { normalizer: (text) => text });
  expect(title.props.accessibilityLabel).toBe('Laisse passer la vague.');
});

it('leaves the spaces of an italic part wider than the line', async () => {
  phone(360, 2);
  await render(<Title type="screenTitle">{"Cet écran <i>n'a pas pu s'afficher</i>"}</Title>);
  expect(screen.getByRole('header')).toHaveTextContent("Cet écran n'a pas pu s'afficher", {
    normalizer: (text) => text,
  });
});
