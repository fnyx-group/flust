import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppSymbol } from '@/ui/brand/app-icon';
import { scaledType } from '@/ui/scaled-type';
import { maxFontScale, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// The symbol over the name, centered, for the lock screen and its cover, which are on the violet of
// the mark. BrandHeader puts the whole mark beside the name.
export function BrandLockup() {
  const styles = useStyles();
  const { t } = useTranslation();
  const scale = useTextScale(maxFontScale.brand);
  return (
    <View style={styles.container} accessible accessibilityRole="header">
      <AppSymbol size={112} />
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
  },
  name: {
    color: colors.text,
  },
}));
