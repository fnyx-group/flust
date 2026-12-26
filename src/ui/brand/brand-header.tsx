import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/ui/brand/app-icon';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The width of the mark, which leaves room for the circle name on the same row.
export const HEADER_MARK = 34;

// The mark beside the name, for the home and the welcome screen.
export function BrandHeader() {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container} accessibilityRole="header">
      <AppIcon size={HEADER_MARK} />
      <Text style={styles.name}>{t('app.name')}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  // Fits the 44 point row of the screen titles. A shorter line would cut the top of "f", "l"
  // and "t" on Android, which keeps the font's descent and trims its ascent.
  name: {
    ...typography.brandLockup,
    lineHeight: 40,
    includeFontPadding: false,
    color: colors.text,
  },
}));
