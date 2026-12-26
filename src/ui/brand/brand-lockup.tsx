import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/ui/brand/app-icon';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The mark over the name, centered, for the lock screen and its cover. BrandHeader puts it beside
// the name.
export function BrandLockup() {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container} accessible accessibilityRole="header">
      <AppIcon size={120} />
      <Text style={styles.name}>{t('app.name')}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    alignItems: 'center',
    gap: spacing.xl,
  },
  name: {
    ...typography.unlockRankName,
    color: colors.text,
  },
}));
