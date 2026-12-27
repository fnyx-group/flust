import { Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { currentStreakMs, streakDisplay, totalCleanDays } from '@/domain/streak';
import { useClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import { COUNTER_GAP, counterType } from '@/features/home/counter-type';
import { figureText, type FigureText } from '@/features/statistics/labels';
import { largeTextScale, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

// The streak in progress and the total of clean days, side by side, or one above the other with
// large text. Both have the same size. The line under them says why the total and the calendar can
// differ: they do not count the same thing.
export function Figures({ journey }: { journey: Journey }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { width, height, fontScale } = useWindowDimensions();
  const stacked = useLargeText();
  const streak = useClock((now) => streakDisplay(currentStreakMs(journey, now)), sameFields);
  const total = useClock((now) => totalCleanDays(journey, now));
  const figures = [
    figureText(t, t('statistics.figures.current'), streak),
    figureText(t, t('statistics.figures.total'), { unit: 'days', days: total }),
  ];
  const line = width - 2 * spacing.screen;
  const room = stacked ? line : (line - 2 * spacing.l) / 2;
  const largest = sizes.figure * Math.min(fontScale, largeTextScale);
  const types = figures.map(({ number, unit }) =>
    counterType({ number, unit, room, windowHeight: height, largest }),
  );
  const type = types.reduce((a, b) => (b.number.fontSize < a.number.fontSize ? b : a));
  return (
    <View style={styles.block}>
      <View style={[styles.figures, stacked && styles.stacked]}>
        {figures.map((figure, index) => (
          <Figure
            key={figure.label}
            figure={figure}
            type={type}
            style={[!stacked && styles.half, index > 0 && (stacked ? styles.below : styles.beside)]}
          />
        ))}
      </View>
      <Text style={styles.note}>{t('statistics.figures.note')}</Text>
    </View>
  );
}

type FigureProps = {
  figure: FigureText;
  type: ReturnType<typeof counterType>;
  style: React.ComponentProps<typeof View>['style'];
};

function Figure({ figure, type, style }: FigureProps) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={figure.spokenLabel} style={[styles.figure, style]}>
      <Text style={styles.label}>{figure.label}</Text>
      <Text numberOfLines={1} allowFontScaling={false} style={[type.number, styles.number]}>
        {figure.number}
        <Text allowFontScaling={false} style={type.unit}>
          {COUNTER_GAP}
          {figure.unit}
        </Text>
      </Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  block: {
    gap: spacing.m,
  },
  figures: {
    flexDirection: 'row',
  },
  stacked: {
    flexDirection: 'column',
    gap: spacing.l,
  },
  figure: {
    gap: spacing.xs,
  },
  half: {
    flex: 1,
  },
  beside: {
    paddingLeft: spacing.l,
    borderLeftWidth: 1,
    borderLeftColor: colors.separator,
  },
  below: {
    paddingTop: spacing.l,
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  label: {
    ...typography.detail,
    color: colors.textSecondary,
  },
  // The last letter of the italic leans past the end of the text.
  number: {
    overflow: 'visible',
    includeFontPadding: false,
    color: colors.text,
  },
  note: {
    ...typography.caption,
    color: colors.muted,
  },
}));
