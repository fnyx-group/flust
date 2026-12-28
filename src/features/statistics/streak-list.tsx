import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { streakHistory } from '@/domain/statistics';
import { useClock } from '@/features/clock/clock-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { streakRowText } from '@/features/statistics/labels';
import { Button } from '@/ui/button';
import { RowGroup } from '@/ui/row-group';
import { SectionLabel } from '@/ui/section-label';
import { fonts, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The latest streaks first; the rest only when asked, so the screen stays short.
const SHOWN_FIRST = 10;

export function StreakList({ journey }: { journey: Journey }) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const now = useClock((time) => time);
  const [showAll, setShowAll] = useState(false);
  const history = streakHistory(journey, now);
  const shown = showAll ? history : history.slice(0, SHOWN_FIRST);

  if (history.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionLabel>{t('statistics.streaks.label')}</SectionLabel>
      <View style={styles.block}>
        <RowGroup>
          {shown.map((streak) => {
            const text = streakRowText(t, i18n.language, streak, deviceOffsetAt, now);
            const current = streak.end === null;
            return (
              <View
                key={streak.start}
                accessible
                accessibilityLabel={text.spokenLabel}
                style={styles.row}
              >
                <Text style={[styles.dates, current && styles.current]}>{text.dates}</Text>
                <Text style={styles.length}>
                  <Text style={[styles.value, current && styles.current]}>{text.value}</Text>
                  {text.unit !== null && <Text style={styles.unit}> {text.unit}</Text>}
                </Text>
              </View>
            );
          })}
        </RowGroup>
        {!showAll && history.length > SHOWN_FIRST && (
          <Button
            variant="plain"
            label={t('statistics.streaks.older')}
            onPress={() => setShowAll(true)}
          />
        )}
      </View>
    </View>
  );
}

// The dates and the length share a line, and the length goes under the dates when both do not
// fit, so that large text never squeezes them.
const useStyles = makeStyles(({ colors }) => ({
  section: {
    gap: spacing.m,
  },
  block: {
    gap: spacing.s,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    columnGap: spacing.m,
    rowGap: spacing.xs,
    minHeight: sizes.row,
    alignContent: 'center',
    paddingVertical: spacing.rowVertical,
  },
  dates: {
    ...typography.row,
    flexShrink: 1,
    color: colors.text,
  },
  current: {
    color: colors.accentText,
  },
  length: {
    marginLeft: 'auto',
  },
  value: {
    ...typography.calendarDay,
    fontFamily: fonts.semiBold,
    color: colors.text,
  },
  unit: {
    ...typography.body,
    color: colors.textSecondary,
  },
}));
