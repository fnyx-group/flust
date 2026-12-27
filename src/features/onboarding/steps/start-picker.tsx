import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { utcToLocal } from '@/domain/local-time';
import type { TimeBounds } from '@/domain/start-point';
import type { Timestamp } from '@/domain/time';
import { deviceCalendar, deviceOffsetAt } from '@/features/shared/device-time';
import { formatClockTime } from '@/features/shared/clock-time';
import { Calendar } from '@/features/shared/time-picker/calendar';
import { formatFullDate, formatShortDate } from '@/features/shared/time-picker/format';
import { TimeSteppers } from '@/features/shared/time-picker/time-steppers';
import { CalendarIcon, ClockIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { spacing } from '@/ui/theme';

type StartPickerProps = {
  at: Timestamp;
  bounds: TimeBounds;
  onSelect: (at: Timestamp) => void;
  // The bounds may be of the day before.
  onOpen: () => void;
};

// The date and the time of a start in the past, each in a row that says it and opens what changes
// it. Both are closed at first, so that the choices under them show too. TalkBack reads
// a row again as what it says changes.
export function StartPicker({ at, bounds, onSelect, onOpen }: StartPickerProps) {
  const { t, i18n } = useTranslation();
  const [{ firstWeekday, hour12 }] = useState(deviceCalendar);
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const local = utcToLocal(at, deviceOffsetAt);

  function toggle(row: 'date' | 'time') {
    if (open !== row) onOpen();
    setOpen(open === row ? null : row);
  }

  return (
    <RowGroup>
      <View>
        <View accessibilityLiveRegion="polite">
          <NavRow
            icon={CalendarIcon}
            label={t('onboarding.start.date')}
            value={formatShortDate(i18n.language, local)}
            accessibilityLabel={[
              t('onboarding.start.date'),
              formatFullDate(i18n.language, local),
            ].join(', ')}
            expanded={open === 'date'}
            onPress={() => toggle('date')}
          />
        </View>
        {open === 'date' && (
          <View style={styles.panel}>
            <Calendar
              selected={at}
              bounds={bounds}
              offsetAt={deviceOffsetAt}
              firstWeekday={firstWeekday}
              onSelect={onSelect}
            />
          </View>
        )}
      </View>
      <View>
        <View accessibilityLiveRegion="polite">
          <NavRow
            icon={ClockIcon}
            label={t('onboarding.start.time')}
            value={formatClockTime(i18n.language, local.hour, local.minute, hour12)}
            expanded={open === 'time'}
            onPress={() => toggle('time')}
          />
        </View>
        {open === 'time' && (
          <View style={styles.panel}>
            <TimeSteppers
              selected={at}
              bounds={bounds}
              offsetAt={deviceOffsetAt}
              hour12={hour12}
              onSelect={onSelect}
            />
          </View>
        )}
      </View>
    </RowGroup>
  );
}

const styles = StyleSheet.create({
  panel: {
    paddingBottom: spacing.m,
  },
});
