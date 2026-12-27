import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { countdownMs, countdownParts, type MinutesAndSeconds } from '@/domain/urge';
import { useClock } from '@/features/clock/clock-context';
import { sameFields } from '@/features/clock/minute-clock';
import { countdownText, spokenCountdown } from '@/features/emergency/labels';
import { CountdownIcon } from '@/ui/icons';
import { Tag } from '@/ui/tag';

function countdownAt(elapsed: number): MinutesAndSeconds {
  return countdownParts(countdownMs(elapsed));
}

// Reads the screen's elapsed clock.
export function CountdownChip() {
  const { t } = useTranslation();
  const parts = useClock(countdownAt, sameFields);
  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={spokenCountdown(t, parts)}
      style={styles.chip}
    >
      <Tag icon={CountdownIcon} label={countdownText(t, parts)} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Beside the close button, a large text takes two lines.
  chip: {
    flexShrink: 1,
  },
});
