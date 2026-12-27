import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/ui/brand/app-icon';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type NotificationPreviewProps = { text: string };

const MARK = 26;

// What a reminder looks like: the app name and neutral text, nothing more.
export function NotificationPreview({ text }: NotificationPreviewProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View accessible accessibilityLabel={t('reminders.previewLabel', { text })} style={styles.card}>
      <View style={styles.header}>
        <AppIcon size={MARK} />
        <Text style={styles.name}>{t('app.name')}</Text>
        <Text style={styles.preview}>{t('reminders.preview')}</Text>
      </View>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  name: {
    ...typography.cardTitle,
    flex: 1,
    color: colors.text,
  },
  preview: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  text: {
    ...typography.row,
    color: colors.text,
  },
}));
