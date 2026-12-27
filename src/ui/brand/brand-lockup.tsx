import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/ui/brand/app-icon';
import { scaledType } from '@/ui/scaled-type';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// The mark over the name, centered, for the lock screen and its cover. BrandHeader puts it beside
// the name.
export function BrandLockup() {
  const styles = useStyles();
  const { t } = useTranslation();
  const scale = useTextScale(maxFontScale.brand);
  return (
    <View style={styles.container} accessible accessibilityRole="header">
      <AppIcon size={120} />
      <Text
        allowFontScaling={false}
        style={[scaledType(typography.brandStacked, scale), styles.name]}
      >
        {t('app.name')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    alignItems: 'center',
    gap: spacing.xl,
  },
  name: {
    color: colors.text,
  },
}));
