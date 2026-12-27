import { useIsFocused } from 'expo-router';
import { use, useEffect, type ReactNode } from 'react';

import { SystemBarsContext } from '@/features/appearance/system-bars';
import { useLock } from '@/features/lock/lock-context';
import { ThemeProvider, useTheme, type FixedThemeName } from '@/ui/theme-context';

type FixedThemeScreenProps = { name: FixedThemeName; children: ReactNode };

// A screen with the same colors in every theme. The system bars follow it while it is the one in
// view: a screen opened over it, and the lock, have the theme of the app. Its route also needs the
// background as its content style (`fixedBackgrounds`), for the time it takes to slide in.
export function FixedThemeScreen({ name, children }: FixedThemeScreenProps) {
  return (
    <ThemeProvider name={name}>
      <Bars />
      {children}
    </ThemeProvider>
  );
}

function Bars() {
  const { dark } = useTheme();
  const holdBars = use(SystemBarsContext);
  const { locked } = useLock();
  const inView = useIsFocused() && !locked;
  useEffect(() => (inView ? holdBars(dark) : undefined), [inView, holdBars, dark]);
  return null;
}
