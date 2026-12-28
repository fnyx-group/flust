import { useWindowDimensions } from 'react-native';

import { maxFontScale, spacing, typography } from '@/ui/theme';
import { titleScale } from '@/ui/title-fit';

const CAPS = {
  screenTitle: maxFontScale.title,
  welcomeTitle: maxFontScale.welcomeTitle,
  currentRankName: maxFontScale.currentRankName,
  unlockRankName: maxFontScale.unlockRankName,
  emptyTitle: maxFontScale.emptyTitle,
  heading: maxFontScale.heading,
} as const;

export type TitleType = keyof typeof CAPS;

// How much a title grows with the system text size, on the width of the screen inside its padding and
// less what stands beside it.
export function useTitleScale(title: string, type: TitleType, beside = 0): number {
  const { width, fontScale } = useWindowDimensions();
  const room = width - 2 * spacing.screen - beside;
  const { fontSize } = typography[type];
  return titleScale({ title, fontSize, room, fontScale, cap: CAPS[type] });
}
