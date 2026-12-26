import { useRouter } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterWarning } from '@/domain/filter-state';
import { ShieldIcon } from '@/ui/icons/shield-icon';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

const HEIGHT = 36;

const LABELS = {
  inactive: 'home.filterInactive',
  unconfirmed: 'home.filterUnconfirmed',
} as const satisfies Record<FilterWarning, string>;

// Takes the place of the circle name in the home header while the filter is inactive or flust
// cannot confirm it, so home keeps its height and its fit on a 667 point phone. Neutral: no circle
// color, no red.
export function FilterChip({ warning }: { warning: FilterWarning }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const label = t(LABELS[warning]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('home.filterInactiveHint')}
      hitSlop={(sizes.touchTarget - HEIGHT) / 2}
      onPress={() => router.push('/filter')}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <ShieldIcon color={colors.text} size={18} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  chip: {
    flexShrink: 1,
    minHeight: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
    paddingHorizontal: spacing.m,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.row,
    flexShrink: 1,
    color: colors.text,
  },
}));
