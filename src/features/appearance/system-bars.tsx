import { StatusBar } from 'expo-status-bar';
import { createContext, useEffect } from 'react';

import { flustPrivacy } from '@/features/shared/flust-privacy';

// The icons of the system bars, light over a dark screen. On Android, React Native sets the
// navigation bar only as the activity is created, and drops a change of the status bar made while no
// activity is in the foreground. flust-privacy sets both, again each time one comes back.
export function SystemBars({ dark }: { dark: boolean }) {
  useEffect(() => {
    void flustPrivacy?.setDarkSystemBars?.(dark).catch(() => undefined);
  }, [dark]);
  return <StatusBar style={dark ? 'light' : 'dark'} />;
}

// Asks for the system bars of a dark or a light screen, and gives the function that lets them go.
// Without the app's theme above, as in a test of one screen, there are no bars to change.
type HoldBars = (dark: boolean) => () => void;

export const SystemBarsContext = createContext<HoldBars>(() => () => undefined);
