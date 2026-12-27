import { Text, View } from 'react-native';

import { LockIcon } from '@/ui/icons';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// The line that says where the data stays. The lock is decoration: the text says it all. On several
// lines, the text starts at the left, so that the lock stays beside the first one.
export function PrivateLine({ text }: { text: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const scale = useTextScale();
  return (
    <View style={styles.line}>
      <View
        style={[styles.lock, { height: typography.detail.lineHeight * scale }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <LockIcon color={colors.textSecondary} size={sizes.iconSmall} />
      </View>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: spacing.s,
  },
  lock: {
    justifyContent: 'center',
  },
  text: {
    ...typography.detail,
    flexShrink: 1,
    color: colors.textSecondary,
  },
}));
