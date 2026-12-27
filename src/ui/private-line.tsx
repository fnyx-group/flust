import { Text, View } from 'react-native';

import { LockIcon } from '@/ui/icons';
import { sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

// The line that says where the data stays. The lock is decoration: the text says it all.
export function PrivateLine({ text }: { text: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.line}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <LockIcon color={colors.textSecondary} size={sizes.iconSmall} />
      </View>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
  },
  text: {
    ...typography.detail,
    flexShrink: 1,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
