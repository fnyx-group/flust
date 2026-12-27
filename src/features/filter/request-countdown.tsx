import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { countdownParts, requestLine, shortRequestLine } from '@/features/filter/labels';
import type { PendingRequest } from '@/features/filter/use-filter-request';
import { countdownUnit, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { StillWave } from '@/ui/wave-drawing';

const WAVE_HEIGHT = 112;

// The time left of a request to weaken the filter, over a wave. The numbers change each second, so
// screen readers skip them: the line above says the time in whole minutes, and is read again as it
// changes.
export function RequestCountdown({ pending }: { pending: PendingRequest }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const large = useLargeText();
  const line = requestLine(t, pending);
  if (pending.phase === 'expired' || line === null) return null;
  const { minutes, seconds } = countdownParts(
    pending.phase === 'waiting' ? pending.waitMs : pending.confirmMs,
  );
  const minutesUnit = ` ${t('filter.request.unit.minutes')}  `;
  const secondsUnit = ` ${t('filter.request.unit.seconds')}`;
  return (
    <View style={styles.container}>
      <View>
        <Text accessibilityLiveRegion="polite" accessibilityLabel={line} style={styles.line}>
          {shortRequestLine(t, pending)}
        </Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text numberOfLines={1} allowFontScaling={false} style={styles.number}>
            {minutes !== null && (
              <>
                {minutes}
                <Text allowFontScaling={false} style={countdownUnit}>
                  {minutesUnit}
                </Text>
              </>
            )}
            {seconds}
            <Text allowFontScaling={false} style={countdownUnit}>
              {secondsUnit}
            </Text>
          </Text>
        </View>
      </View>
      {!large && <StillWave height={WAVE_HEIGHT} color={colors.wave} />}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    gap: spacing.l,
  },
  line: {
    ...typography.paragraph,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  // Already the largest text on screen: it does not follow the system text size.
  number: {
    ...typography.countdownNumber,
    // The italic leans past the end of the text, which cuts it.
    overflow: 'visible',
    paddingHorizontal: spacing.s,
    textAlign: 'center',
    color: colors.text,
  },
}));
