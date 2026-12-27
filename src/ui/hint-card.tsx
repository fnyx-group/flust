import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type HintCardProps = {
  // Calm for a reminder, caution for a warning where nothing is erased, danger for a loss.
  tone: 'calm' | 'caution' | 'danger';
  icon: Icon;
  children: ReactNode;
};

const COLORS = {
  calm: 'text',
  caution: 'onCautionSurface',
  danger: 'onDangerSurface',
} as const;

// A short text that must not be missed, on a card of its own. The icon is decoration: the text says
// it all.
export function HintCard({ tone, icon: HintIcon, children }: HintCardProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = colors[COLORS[tone]];
  return (
    <View style={[styles.card, styles[tone]]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <HintIcon color={color} size={sizes.hintIcon} />
      </View>
      <Text
        style={[tone === 'calm' ? typography.hint : typography.hintStrong, styles.text, { color }]}
      >
        {children}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.hintGap,
    padding: spacing.hint,
    borderRadius: radii.hint,
  },
  calm: {
    backgroundColor: colors.accentSurface,
  },
  caution: {
    backgroundColor: colors.cautionSurface,
  },
  danger: {
    backgroundColor: colors.dangerSurface,
  },
  text: {
    flex: 1,
  },
}));
