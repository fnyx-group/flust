import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { currentStreak } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import { COUNTER_GAP, counterHeight, counterType, phraseType } from '@/features/home/counter-type';
import { currentParts, spokenCounter, type CounterParts } from '@/features/home/labels';
import { useRouter } from '@/features/navigation/use-router';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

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

function Count({ parts, room, windowHeight }: CountProps) {
  const styles = useStyles();
  return (
    <>
      <View style={[styles.place, { height: counterHeight(windowHeight) }]}>
        {'phrase' in parts ? (
          <Phrase phrase={parts.phrase} room={room} windowHeight={windowHeight} />
        ) : (
          <NumberAndUnit
            number={parts.number}
            unit={parts.unit}
            room={room}
            windowHeight={windowHeight}
          />
        )}
      </View>
      <Text style={styles.under}>{parts.under}</Text>
    </>
  );
}

type Space = Omit<CountProps, 'parts'>;

function NumberAndUnit({ number, unit, ...space }: Space & { number: string; unit: string }) {
  const styles = useStyles();
  const type = counterType({ number, unit, ...space });
  return (
    <Text numberOfLines={1} allowFontScaling={false} style={[type.number, styles.number]}>
      {number}
      <Text allowFontScaling={false} style={[type.unit, styles.unit]}>
        {COUNTER_GAP}
        {unit}
      </Text>
    </Text>
  );
}

function Phrase({ phrase, ...space }: Space & { phrase: string }) {
  const styles = useStyles();
  const { lines, text } = phraseType({ phrase, large: useLargeText(), ...space });
  return (
    <Text numberOfLines={lines} allowFontScaling={false} style={[text, styles.number]}>
      {phrase}
    </Text>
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
    paddingHorizontal: spacing.s,
    textAlign: 'center',
    includeFontPadding: false,
    color: colors.text,
  },
  unit: {
    color: colors.textSecondary,
  },
  under: {
    ...typography.streakRest,
    textAlign: 'center',
    color: colors.textSecondary,
  },
}));
