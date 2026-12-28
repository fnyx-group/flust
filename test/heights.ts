import { screen } from 'expo-router/testing-library';
import { StyleSheet, type TextStyle } from 'react-native';

import { fontOf } from './font-file';

type Drawn = ReturnType<typeof screen.getByRole>;

// Tests lay nothing out. This gives the height of what is drawn, in points, from its styles and the
// bundled fonts, for what flust uses: columns, rows with one part that takes the rest of the line,
// and texts that wrap. It is meant for how much of a screen is in view, not for a point or two.

// The default line of a text without a line height, in shares of its size.
const LINE = 1.21;

const styleOf = ({ props }: Drawn) => StyleSheet.flatten<TextStyle>(props.style as TextStyle) ?? {};
const points = (...values: unknown[]) =>
  values.find((value): value is number => typeof value === 'number') ?? 0;
const partsOf = ({ children }: Drawn) =>
  children.filter((child): child is Drawn => typeof child !== 'string');

function wordsOf({ children }: Drawn): string {
  return children.map((child) => (typeof child === 'string' ? child : wordsOf(child))).join('');
}

function textWidth(text: string, style: TextStyle, scale: number): number {
  const { fontFamily, fontSize = 0, letterSpacing = 0 } = style;
  const font = fontOf(fontFamily as Parameters<typeof fontOf>[0]);
  return (font.width(text) * fontSize + text.length * points(letterSpacing)) * scale;
}

function linesOf(text: string, room: number, width: (part: string) => number): number {
  let lines = 1;
  let line = '';
  for (const word of text.split(' ')) {
    const longer = line === '' ? word : `${line} ${word}`;
    const wraps = line !== '' && width(longer) > room;
    if (wraps) lines += 1;
    line = wraps ? word : longer;
  }
  return lines;
}

const verticalOf = (style: TextStyle) =>
  points(style.paddingTop, style.paddingVertical, style.padding) +
  points(style.paddingBottom, style.paddingVertical, style.padding);
const horizontalOf = (style: TextStyle) =>
  points(style.paddingLeft, style.paddingHorizontal, style.padding) +
  points(style.paddingRight, style.paddingHorizontal, style.padding);
const marginsOf = (style: TextStyle) =>
  points(style.marginTop, style.marginVertical) + points(style.marginBottom, style.marginVertical);

// With its margins, in a place `width` points wide.
export function heightOf(drawn: Drawn, width: number, fontScale: number): number {
  const style = styleOf(drawn);
  const inside = width - horizontalOf(style);
  const least = points(style.height, style.minHeight);
  return marginsOf(style) + Math.max(least, verticalOf(style) + contentOf(drawn, inside));

  function contentOf(view: Drawn, room: number): number {
    if (view.type === 'Text') {
      const scale = view.props.allowFontScaling === false ? 1 : fontScale;
      const line = points(style.lineHeight) || points(style.fontSize) * LINE;
      return linesOf(wordsOf(view), room, (part) => textWidth(part, style, scale)) * line * scale;
    }
    const parts = partsOf(view);
    const gaps = points(style.gap) * Math.max(0, parts.length - 1);
    if (style.flexDirection !== 'row') {
      return parts.reduce((sum, part) => sum + heightOf(part, room, fontScale), gaps);
    }
    const taken = parts.reduce((sum, part) => sum + points(styleOf(part).width), gaps);
    return Math.max(
      0,
      ...parts.map((part) =>
        heightOf(part, points(styleOf(part).width) || room - taken, fontScale),
      ),
    );
  }
}

const holds = (view: Drawn, wanted: Drawn): boolean =>
  view === wanted || partsOf(view).some((part) => holds(part, wanted));

// How far the bottom of `wanted` is under the top of `column`, whose parts are one under the other
// down to it, but for the rows it is in.
export function bottomOf(wanted: Drawn, column: Drawn, width: number, fontScale: number): number {
  if (column === wanted) return heightOf(column, width, fontScale);
  const style = styleOf(column);
  const parts = partsOf(column);
  const inside = width - horizontalOf(style);
  const index = parts.findIndex((part) => holds(part, wanted));
  const part = parts[index];
  if (part === undefined) throw new Error('It is not in there.');
  const start =
    points(style.marginTop, style.marginVertical) +
    points(style.paddingTop, style.paddingVertical, style.padding);
  if (style.flexDirection === 'row') {
    const others = parts.reduce(
      (sum, other) => sum + (other === part ? 0 : points(styleOf(other).width)),
      points(style.gap) * (parts.length - 1),
    );
    return start + bottomOf(wanted, part, inside - others, fontScale);
  }
  const before = parts
    .slice(0, index)
    .reduce((sum, other) => sum + heightOf(other, inside, fontScale) + points(style.gap), start);
  return before + bottomOf(wanted, part, inside, fontScale);
}
