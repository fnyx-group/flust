import { Text, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type HintCardProps = {
  // Caution where nothing is erased, danger for a loss.
  tone: 'caution' | 'danger';
  icon: Icon;
  // A first sentence that stands out, over the rest. Without one, the text stands out whole.
  title?: string;
  children?: string;
};

const COLORS = {
  caution: 'onCautionSurface',
  danger: 'onDangerSurface',
} as const;

const NEW_LINE = '\n';

// A warning that must not be missed: the only thing on a colored card. The icon is decoration, since
// the text says it all.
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
        <Text style={[typography.hintStrong, styles.text, { color }]}>{children}</Text>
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
