import { StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { headerCircle } from '@/features/home/labels';
import { typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

type CircleNameProps = { journey: Journey; unlockedRanks: readonly RankId[] };

// The circle of the current rank in its color, or "First day" before it, in the home header.
export function CircleName({ journey, unlockedRanks }: CircleNameProps) {
  const { colors, circleTextColors } = useTheme();
  const { t } = useTranslation();
  const standing = useClock((now) => rankStanding(journey, unlockedRanks, now), sameStanding);
  const { text, circle } = headerCircle(t, standing);
  const color = circle === null ? colors.textSecondary : circleTextColors[circle];
  return <Text style={[styles.name, { color }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  name: {
    ...typography.row,
    flexShrink: 1,
    textAlign: 'right',
  },
});
