import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { utcToLocal, type UtcOffsetAt } from '@/domain/local-time';
import { stepHour, stepMinute, type TimeBounds } from '@/domain/start-point';
import type { Timestamp } from '@/domain/time';
import type { ChangeTime } from '@/features/shared/time-picker/change-time';
import { formatHour, formatMinute } from '@/features/shared/time-picker/format';
import { Stepper } from '@/ui/stepper';
import { spacing } from '@/ui/theme';

type TimeSteppersProps = {
  selected: Timestamp;
  bounds: TimeBounds;
  offsetAt: UtcOffsetAt;
  hour12: boolean;
  onSelect: (change: ChangeTime) => void;
};

export function TimeSteppers({ selected, bounds, offsetAt, hour12, onSelect }: TimeSteppersProps) {
  const { t, i18n } = useTranslation();
  const { hour, minute } = utcToLocal(selected, offsetAt);
  const earlierHour: ChangeTime = (from) => stepHour(from, -1, bounds);
  const laterHour: ChangeTime = (from) => stepHour(from, 1, bounds);
  const earlierMinute: ChangeTime = (from) => stepMinute(from, -1, bounds);
  const laterMinute: ChangeTime = (from) => stepMinute(from, 1, bounds);

  return (
    <View style={styles.row}>
      <Stepper
        label={t('timePicker.hour')}
        value={formatHour(i18n.language, hour, hour12)}
        decrementLabel={t('timePicker.earlierHour')}
        incrementLabel={t('timePicker.laterHour')}
        canDecrement={earlierHour(selected) !== selected}
        canIncrement={laterHour(selected) !== selected}
        onDecrement={() => onSelect(earlierHour)}
        onIncrement={() => onSelect(laterHour)}
      />
      <Stepper
        label={t('timePicker.minute')}
        value={formatMinute(minute)}
        decrementLabel={t('timePicker.earlierMinute')}
        incrementLabel={t('timePicker.laterMinute')}
        canDecrement={earlierMinute(selected) !== selected}
        canIncrement={laterMinute(selected) !== selected}
        onDecrement={() => onSelect(earlierMinute)}
        onIncrement={() => onSelect(laterMinute)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Side by side from 332 points wide, whatever the text size: on a narrower screen they stack.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.m,
  },
});
