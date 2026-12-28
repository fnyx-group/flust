import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Mood } from '@/domain/check-in';
import { moodOptions, moodValue } from '@/features/check-in/labels';
import { MoodFace } from '@/features/check-in/mood-face';
import { Pressable } from '@/ui/pressable';
import { SectionLabel } from '@/ui/section-label';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type MoodPickerProps = { selected: Mood | null; onSelect: (mood: Mood) => void };

// A row of faces with the meaning of both ends under it. One can be chosen, so screen readers
// announce them as radio buttons, each by its number. The end labels are part of the first and
// last ones and hidden on their own. The number of the chosen face is also written beside the
// label: the choice does not rely on the color of its tile, nor on reading a face.
export function MoodPicker({ selected, onSelect }: MoodPickerProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <SectionLabel over="question">{t('checkIn.mood')}</SectionLabel>
        {/* Its line is there before a choice, so that nothing moves when it shows. */}
        <Text importantForAccessibility="no" accessibilityElementsHidden style={styles.value}>
          {selected === null ? ' ' : moodValue(t, selected)}
        </Text>
      </View>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('checkIn.mood')}
        style={styles.row}
      >
        {moodOptions(t).map(({ value, spokenLabel }) => {
          const checked = value === selected;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={spokenLabel}
              accessibilityState={{ checked }}
              onPress={() => onSelect(value)}
              style={({ pressed }) => [
                styles.tile,
                checked && styles.checked,
                pressed && styles.pressed,
              ]}
            >
              <MoodFace
                mood={value}
                color={checked ? colors.onAccent : colors.text}
                bold={checked}
              />
            </Pressable>
          );
        })}
      </View>
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={styles.ends}
      >
        <Text style={styles.end}>{t('checkIn.moodLow')}</Text>
        <Text style={[styles.end, styles.highEnd]}>{t('checkIn.moodHigh')}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    gap: spacing.s,
  },
  heading: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.l,
    paddingBottom: spacing.xxs,
  },
  value: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.chipGap,
  },
  tile: {
    flex: 1,
    minHeight: sizes.moodTile,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.choice,
    backgroundColor: colors.surface,
  },
  checked: {
    backgroundColor: colors.accent,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.l,
  },
  end: {
    ...typography.caption,
    flexShrink: 1,
    color: colors.textSecondary,
  },
  highEnd: {
    textAlign: 'right',
  },
}));
