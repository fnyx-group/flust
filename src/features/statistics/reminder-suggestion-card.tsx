import { Linking, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { StatisticsFacts } from '@/domain/statistics';
import { deviceCalendar } from '@/features/shared/device-time';
import { suggestionText } from '@/features/statistics/labels';
import { useReminderSuggestion } from '@/features/statistics/use-reminder-suggestion';
import { Button } from '@/ui/button';
import { LeaveIcon } from '@/ui/icons';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// A calm card under the hours it comes from: what was counted, one question, and two answers of the
// same weight. A yes leaves a line that says where the reminder is.
export function ReminderSuggestionCard({ facts }: { facts: StatisticsFacts }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const { state, accept, refuse } = useReminderSuggestion(facts);
  const { offer, accepted, notice } = state;
  if (accepted) {
    return <Text style={styles.text}>{t('statistics.suggestion.accepted')}</Text>;
  }
  if (offer === null) return null;
  const { hour12 } = deviceCalendar();
  const text = suggestionText(t, i18n.language, offer.suggestion, hour12);
  return (
    <View style={styles.card}>
      <Text style={styles.text}>{text.pattern}</Text>
      <Text style={styles.source}>{text.source}</Text>
      <Text style={styles.text}>{text.question}</Text>
      {notice !== null && (
        <Text accessibilityRole="alert" style={styles.source}>
          {t(notice === 'denied' ? 'reminders.denied' : 'reminders.saveFailed')}
        </Text>
      )}
      <View style={styles.answers}>
        {notice === 'denied' && (
          <Button
            variant="secondary"
            icon={LeaveIcon}
            label={t('reminders.openSettings')}
            onPress={() => void Linking.openSettings().catch(() => undefined)}
          />
        )}
        <Button variant="secondary" label={t('statistics.suggestion.yes')} onPress={accept} />
        <Button variant="secondary" label={t('statistics.suggestion.no')} onPress={refuse} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.m,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  text: {
    ...typography.paragraph,
    color: colors.text,
  },
  source: {
    ...typography.body,
    color: colors.textSecondary,
  },
  answers: {
    gap: spacing.s,
    paddingTop: spacing.xs,
  },
}));
