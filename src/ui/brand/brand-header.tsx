import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/ui/brand/app-icon';
import { scaledType } from '@/ui/scaled-type';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// The width of the mark, which leaves room for the circle name on the same row.
export const HEADER_MARK = 34;

// The mark beside the name, for the home and the welcome screen.
export function BrandHeader() {
  const styles = useStyles();
  const { t } = useTranslation();
  const scale = useTextScale(maxFontScale.brand);
  return (
    <View style={styles.container} accessibilityRole="header">
      <AppIcon size={HEADER_MARK} />
      <Text
        allowFontScaling={false}
        style={[scaledType(typography.brandLockup, scale), styles.name]}
      >
        {t('app.name')}
      </Text>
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
    includeFontPadding: false,
    color: colors.text,
  },
}));
