import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayNumber } from '@/domain/local-time';
import { useClock } from '@/features/clock/clock-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { formatDay } from '@/features/shared/time-picker/format';
import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// "Vendredi 18 décembre". It changes at local midnight.
export function TodayLine() {
  const styles = useStyles();
  const { i18n } = useTranslation();
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  return <Text style={styles.today}>{formatDay(i18n.language, today)}</Text>;
}

const useStyles = makeStyles(({ colors }) => ({
  today: {
    ...typography.row,
    textAlign: 'center',
    color: colors.text,
  },
}));
