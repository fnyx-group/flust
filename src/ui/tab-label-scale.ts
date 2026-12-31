import { maxFontScale, typography } from '@/ui/theme';
import { titleScale } from '@/ui/title-fit';

// What the navigator keeps on each side of a tab.
export const TAB_PADDING = 5;

// The size of the labels, the same for all: they stop growing where the longest one fills its tab,
// such as "Einstellungen", which gets a little smaller on the narrowest screens.
export function tabLabelScale(labels: readonly string[], width: number, fontScale: number): number {
  const { fontSize } = typography.tabLabel;
  const room = width / labels.length - 2 * TAB_PADDING;
  const scales = labels.map((label) =>
    // A label is on one line, its spaces included.
    titleScale({
      title: label.replaceAll(' ', '\u00a0'),
      fontSize,
      room,
      fontScale,
      cap: maxFontScale.tabLabel,
    }),
  );
  return Math.min(...scales);
}
