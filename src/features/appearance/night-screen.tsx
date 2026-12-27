import { useIsFocused } from 'expo-router';
import { use, useEffect, type ReactNode } from 'react';

import { NightBarsContext } from '@/features/appearance/night-bars';
import { useLock } from '@/features/lock/lock-context';
import { ThemeProvider } from '@/ui/theme-context';

// A screen that is dark in every theme. The system bars follow it while it is the one in view: a
// screen opened over it, and the lock, have the theme of the app. Its route also needs
// `nightBackground` as its content style, for the time it takes to slide in.
export function NightScreen({ children }: { children: ReactNode }) {
  const holdBars = use(NightBarsContext);
  const { locked } = useLock();
  const inView = useIsFocused() && !locked;
  useEffect(() => (inView ? holdBars() : undefined), [inView, holdBars]);
  return <ThemeProvider name="dark">{children}</ThemeProvider>;
}
