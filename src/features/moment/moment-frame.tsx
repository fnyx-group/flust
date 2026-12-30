import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { NightScreen } from '@/features/appearance/night-screen';
import { ClockContext } from '@/features/clock/clock-context';
import { createElapsedClock } from '@/features/clock/elapsed-clock';
import { nativeElapsedClockDeps } from '@/features/clock/native-clock';
import { KeepScreenOn } from '@/features/emergency/keep-screen-on';
import { useGoBack } from '@/features/navigation/use-go-back';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CloseIcon } from '@/ui/icons';
import { InPlace } from '@/ui/in-place';
import { Screen } from '@/ui/screen';
import { spacing } from '@/ui/theme';

// What the breathing and the exercises share when they are opened outside of an urge: a way out at each
// end, and a phone that stays on. This is no visit: nothing of it is recorded
// (docs/decisions/0074-more-ways-through-an-urge.md).
export function MomentFrame({ children }: { children: ReactNode }) {
  return (
    <NightScreen>
      <Frame>{children}</Frame>
    </NightScreen>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const leave = useGoBack('/moment');
  const [clock] = useState(() => createElapsedClock(nativeElapsedClockDeps));
  return (
    <Screen bottomInset>
      <ClockContext value={clock}>
        <KeepScreenOn />
      </ClockContext>
      <View style={styles.header}>
        <IconButton accessibilityLabel={t('moment.close')} icon={CloseIcon} onPress={leave} />
      </View>
      <InPlace opened>{children}</InPlace>
      <View style={styles.finish}>
        <Button label={t('moment.finish')} onPress={leave} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
  },
  finish: {
    paddingTop: spacing.m,
  },
});
