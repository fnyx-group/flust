import { largeTextScale, sizes } from '@/ui/theme';

// The narrowest screen, at the default text size, with room for the name of a circle beside its
// ranks. Larger text needs a wider one.
const BESIDE_FROM = 360;

const COLUMNS = 3;
const COLUMNS_LARGE_TEXT = 2;

export type CollectionLayout =
  // The ranks beside the name of their circle, in cells that grow with the text, so that a name
  // which fits at the default size fits at every size.
  | { readonly beside: true; readonly cell: number }
  // Under it, in cells that share the line.
  | { readonly beside: false; readonly columns: number };

// test/collection-fit.test.ts checks every name against the bundled fonts.
export function collectionLayout(width: number, fontScale: number): CollectionLayout {
  const scale = Math.max(1, fontScale);
  if (width >= BESIDE_FROM * scale) return { beside: true, cell: sizes.rankCell * scale };
  return { beside: false, columns: fontScale > largeTextScale ? COLUMNS_LARGE_TEXT : COLUMNS };
}
