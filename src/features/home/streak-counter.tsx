import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { currentStreak } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import { COUNTER_GAP, counterHeight, counterType } from '@/features/home/counter-type';
import { currentParts, spokenCounter, type CounterParts } from '@/features/home/labels';
import { useRouter } from '@/features/navigation/use-router';
import { pressedOpacity, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The number with its unit beside it, and a quieter line under them. Screen readers read the whole
// counter as one sentence instead. Like the rank row, it opens the journey tab.
export function StreakCounter({ journey }: { journey: Journey }) {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const { width, height } = useWindowDimensions();
  const streak = useClock((now) => currentStreak(journey, now), sameFields);
  const parts = currentParts(t, streak);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenCounter(t, streak)}
      accessibilityHint={t('home.rank.hint')}
      onPress={() => router.navigate('/journey')}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {parts === null ? (
        <View style={[styles.clock, { minHeight: counterHeight(height) }]}>
          <Text style={styles.wrongClock}>{t('home.streak.clockBehind')}</Text>
        </View>
      ) : (
        <Count
          parts={parts}
          room={width - 2 * spacing.screen - 2 * spacing.s}
          windowHeight={height}
        />
      )}
    </Pressable>
  );
}

type CountProps = { parts: CounterParts; room: number; windowHeight: number };

function Count({ parts: { number, unit, under }, room, windowHeight }: CountProps) {
  const styles = useStyles();
  const type = counterType({ number, unit, room, windowHeight });
  return (
    <>
      <View style={[styles.place, { height: counterHeight(windowHeight) }]}>
        <Text numberOfLines={1} allowFontScaling={false} style={[type.number, styles.number]}>
          {number}
          <Text allowFontScaling={false} style={type.unit}>
            {COUNTER_GAP}
            {unit}
          </Text>
        </Text>
      </View>
      <Text style={styles.under}>{under}</Text>
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  pressed: {
    opacity: pressedOpacity,
  },
  // A smaller number sits at the bottom, by its line.
  place: {
    justifyContent: 'flex-end',
  },
  clock: {
    justifyContent: 'center',
  },
  wrongClock: {
    ...typography.cardTitle,
    textAlign: 'center',
    color: colors.text,
  },
  number: {
    // The last letter of the italic leans past the end of the text, and Android cuts it by default.
    // The padding is for iOS, which always cuts there.
    overflow: 'visible',
    paddingHorizontal: spacing.s,
    textAlign: 'center',
    includeFontPadding: false,
    color: colors.text,
  },
  under: {
    ...typography.streakRest,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
