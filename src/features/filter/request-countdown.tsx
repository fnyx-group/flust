import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterRequestPhase } from '@/domain/filter-request';
import { countdownParts, requestLine, shortRequestLine } from '@/features/filter/labels';
import { countdownUnit, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// The time left of a request to weaken the filter or to unblock apps. The numbers change each second, so
// screen readers skip them: the line above says the time in whole minutes, and is read again as it
// changes.
export function RequestCountdown({ pending }: { pending: FilterRequestPhase }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const line = requestLine(t, pending);
  if (pending.phase === 'expired' || line === null) return null;
  const { minutes, seconds } = countdownParts(
    pending.phase === 'waiting' ? pending.waitMs : pending.confirmMs,
  );
  const minutesUnit = ` ${t('filter.request.unit.minutes')}  `;
  const secondsUnit = ` ${t('filter.request.unit.seconds')}`;
  return (
    <View>
      <Text accessibilityLiveRegion="polite" accessibilityLabel={line} style={styles.line}>
        {shortRequestLine(t, pending)}
      </Text>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text numberOfLines={1} allowFontScaling={false} style={styles.number}>
          {minutes !== null && (
            <>
              {minutes}
              <Text allowFontScaling={false} style={[countdownUnit, styles.unit]}>
                {minutesUnit}
              </Text>
            </>
          )}
          {seconds}
          <Text allowFontScaling={false} style={[countdownUnit, styles.unit]}>
            {secondsUnit}
          </Text>
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: {
    ...typography.paragraph,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  // Already the largest text on screen: it does not follow the system text size.
  number: {
    ...typography.countdownNumber,
    textAlign: 'center',
    color: colors.text,
  },
  unit: {
    color: colors.textSecondary,
  },
}));
