import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, type RankId } from '@/domain/ranks';
import { counterSize, currentStreakMs, streakDisplay } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import { counterParts, spokenCounter } from '@/features/home/labels';
import { ProgressRing } from '@/ui/progress-ring';
import { scaledType } from '@/ui/scaled-type';
import {
  maxFontScale,
  pressedOpacity,
  sizes,
  spacing,
  streakNumberType,
  streakUnitType,
  typography,
} from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

type StreakCounterProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
  // Chosen by the home screen to fit its height (fitHome).
  ring: number;
};

// The number alone in the ring, its unit under it, and for hours the minutes on a quieter line.
// The ring fills toward the next rank, or toward the first day. None of it follows the system
// text size: the ring's size depends on the screen, and the number is already the largest text
// on screen. Screen readers read the whole counter as one sentence instead. Like the rank line,
// it opens the ranks tab, which shows where the ring is heading.
export function StreakCounter({ journey, unlockedRanks, announcedSeal, ring }: StreakCounterProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const display = useClock((now) => streakDisplay(currentStreakMs(journey, now)), sameFields);
  const fraction = useClock(
    (now) => rankStanding(journey, unlockedRanks, now, announcedSeal).fraction,
  );
  const scale = useTextScale(maxFontScale.streakCounter);
  const number = streakNumberType(ring, counterSize(display));
  const unit = streakUnitType(ring);
  const parts = counterParts(t, display);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spokenCounter(t, display)}
      accessibilityHint={t('home.rank.hint')}
      onPress={() => router.navigate('/ranks')}
      style={({ pressed }) => [styles.container, pressed && styles.pressed]}
    >
      <ProgressRing
        fraction={fraction}
        size={ring}
        strokeWidth={sizes.streakRingStroke}
        trackColor={colors.lockedFill}
      >
        <Text
          numberOfLines={1}
          allowFontScaling={false}
          style={[scaledType(number, scale), styles.number]}
        >
          {parts.number}
        </Text>
        <Text allowFontScaling={false} style={[scaledType(unit, scale), styles.unit]}>
          {parts.unit}
        </Text>
        {parts.rest !== null && (
          <Text maxFontSizeMultiplier={maxFontScale.streakCounter} style={styles.rest}>
            {parts.rest}
          </Text>
        )}
      </ProgressRing>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    alignItems: 'center',
  },
  pressed: {
    opacity: pressedOpacity,
  },
  number: {
    color: colors.text,
    includeFontPadding: false,
  },
  unit: {
    // The tail of the "j" goes past the left edge of the text, and Android cuts it by default. The
    // padding is for iOS, which always cuts there.
    overflow: 'visible',
    paddingHorizontal: spacing.s,
    color: colors.textSecondary,
  },
  rest: {
    ...typography.streakRest,
    color: colors.muted,
  },
}));
