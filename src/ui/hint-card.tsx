import { Text, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type HintCardProps = {
  // Quiet for something good to know, calm for a reminder, caution for a warning where nothing is
  // erased, danger for a loss.
  tone: 'quiet' | 'calm' | 'caution' | 'danger';
  icon: Icon;
  // A first sentence that stands out, over the rest. A card that warns without one stands out whole.
  title?: string;
  children?: string;
};

const COLORS = {
  quiet: 'text',
  calm: 'text',
  caution: 'onCautionSurface',
  danger: 'onDangerSurface',
} as const;

const NEW_LINE = '\n';

const WARNS = { quiet: false, calm: false, caution: true, danger: true } as const;

// A short text that must not be missed, on a card of its own. The icon is decoration: the text says
// it all.
export function HintCard({ tone, icon: HintIcon, title, children }: HintCardProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const color = colors[COLORS[tone]];
  return (
    <View style={[styles.card, styles[tone]]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <HintIcon color={color} size={sizes.hintIcon} />
      </View>
      {title === undefined ? (
        <Text
          style={[WARNS[tone] ? typography.hintStrong : typography.hint, styles.text, { color }]}
        >
          {children}
        </Text>
      ) : (
        // One text, which screen readers read at once.
        <Text style={[typography.hint, styles.text, { color }]}>
          <Text style={typography.hintStrong}>{title}</Text>
          {children !== undefined && NEW_LINE}
          {children}
        </Text>
      )}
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
  quiet: {
    backgroundColor: colors.surface,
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
