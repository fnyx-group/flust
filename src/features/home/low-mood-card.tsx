import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { showLowMoodCard } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { useClock } from '@/features/clock/clock-context';
import { useRouter } from '@/features/navigation/use-router';
import { useSession } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CloseIcon } from '@/ui/icons';
import { ignoreLateTaps } from '@/ui/late-taps';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

// A calm card after several low mood check-ins: no red, no accent, no animation. It suggests
// talking to someone, names the emergency number without a country, which holds wherever the
// person is, and opens the help numbers. Closing it hides it until the next local day. It comes first
// on home, whole without scrolling at the default text size. Large text would push its button under
// the pinned ones, so the button then opens the card.
export function LowMoodCard() {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const large = useLargeText();
  const storage = useStorage();
  const { checkIns, lowMoodDismissedDay, dismissLowMood } = useSession();
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  if (!showLowMoodCard(checkIns, today, lowMoodDismissedDay)) return null;

  // The card closes at once even if the day cannot be stored: an error about closing a message
  // would weigh more than seeing it again after a relaunch. What is under it on home comes up in its
  // place.
  function dismiss() {
    ignoreLateTaps();
    dismissLowMood(today);
    void storage.settings.saveLowMoodDismissedDay(today);
  }

  const text = <Text style={styles.text}>{t('home.lowMood.text')}</Text>;
  const help = (
    <Button
      variant="secondary"
      label={t('home.lowMood.help')}
      onPress={() => router.push('/help')}
    />
  );
  return (
    <View style={styles.card}>
      <View style={styles.firstLine}>
        <View style={[styles.beside, !large && styles.besideText]}>{large ? help : text}</View>
        <IconButton
          variant="bare"
          accessibilityLabel={t('home.lowMood.dismiss')}
          icon={CloseIcon}
          onPress={dismiss}
        />
      </View>
      {large && text}
      <Text style={styles.emergency}>{t('home.lowMood.emergency')}</Text>
      {!large && <View style={styles.help}>{help}</View>}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.s,
    paddingTop: spacing.m,
    paddingBottom: spacing.card,
    paddingLeft: spacing.card,
    paddingRight: spacing.m,
    marginTop: spacing.m,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  firstLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.m,
  },
  beside: {
    flex: 1,
  },
  besideText: {
    paddingTop: spacing.s,
  },
  text: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  emergency: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  // As far from the right side of the card as from the left one.
  help: {
    paddingTop: spacing.xs,
    paddingRight: spacing.card - spacing.m,
  },
}));
