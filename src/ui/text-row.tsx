import { Text, View } from 'react-native';

import { CheckIcon, type Icon } from '@/ui/icons';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

type TextRowProps = {
  icon: Icon;
  children: string;
  // For a text that can appear while the screen is open: TalkBack reads it then.
  announced?: boolean;
  // With a check at the end, for what something holds. Screen readers skip it: a label over the rows
  // must say what they are.
  checked?: boolean;
};

// A row of a RowGroup that only says something. The icon is decoration, and stays beside the first
// line.
export function TextRow({
  icon: RowIcon,
  children,
  announced = false,
  checked = false,
}: TextRowProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const scale = useTextScale();
  return (
    <View style={styles.row}>
      <View
        style={[styles.icon, { height: typography.paragraphSmall.lineHeight * scale }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <RowIcon color={colors.text} />
      </View>
      <Text accessibilityLiveRegion={announced ? 'polite' : 'none'} style={styles.text}>
        {children}
      </Text>
      {checked && (
        <View
          style={[styles.icon, { height: typography.paragraphSmall.lineHeight * scale }]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <CheckIcon color={colors.textSecondary} size={sizes.chevron} />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.rowGap,
    paddingVertical: spacing.l,
  },
  icon: {
    justifyContent: 'center',
  },
  text: {
    ...typography.paragraphSmall,
    flex: 1,
    color: colors.text,
  },
}));
