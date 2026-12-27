import { largeTextScale, sizes, spacing, typography } from '@/ui/theme';

// The least width of a short number, so that the names of a list line up.
export const NUMBER_COLUMN = 64;

// More than a short code, such as "0800 32 123", leaves a name no room beside it.
const SHORT_CODE = 4;

// The width of a figure, and of a letter in the middle of a long word, in shares of the text size.
// test/help-fit.test.ts checks them against the bundled fonts, on every entry.
const FIGURE = 0.62;
const LETTER = 0.5;

// Inline: the number, the name and the button on one line. Over: the number over the name, beside
// the button. Stacked: the number and the button, then the name under them, on the whole width.
export type RowLayout = 'inline' | 'over' | 'stacked';

type Row = {
  readonly number: string;
  readonly name: string;
  // Of the window, in points.
  readonly width: number;
  readonly fontScale: number;
};

// What a row leaves to its texts, for each layout.
export function textRoom(layout: RowLayout, { number, width, fontScale }: Row): number {
  const line = width - 2 * spacing.screen;
  if (layout === 'stacked') return line;
  const beside = line - spacing.rowGap - sizes.callButton;
  if (layout === 'over') return beside;
  const figures = number.length * FIGURE * typography.helpNumber.fontSize * fontScale;
  return beside - spacing.rowGap - Math.max(NUMBER_COLUMN, figures);
}

// A platform breaks a word wider than its line anywhere in it: the name goes under the number
// before that, as it does with large text.
export function rowLayout(row: Row): RowLayout {
  if (row.fontScale > largeTextScale) return 'stacked';
  const layout = row.number.length <= SHORT_CODE ? 'inline' : 'over';
  const longest = Math.max(...row.name.split(' ').map((word) => word.length));
  const widest = longest * LETTER * typography.row.fontSize * row.fontScale;
  return widest <= textRoom(layout, row) ? layout : 'stacked';
}
