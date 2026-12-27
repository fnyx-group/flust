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

// The width of a title's line, on the width of the screen inside its padding and less what stands
// beside it, and how much the title grows there with the system text size.
export function useTitleScale(title: string, type: TitleType, beside = 0) {
  const { width, fontScale } = useWindowDimensions();
  const room = width - 2 * spacing.screen - beside;
  const { fontSize } = typography[type];
  return { room, scale: titleScale({ title, fontSize, room, fontScale, cap: CAPS[type] }) };
}
