import { useIsFocused } from 'expo-router';
import { use, useEffect, type ReactNode } from 'react';

import { SystemBarsContext } from '@/features/appearance/system-bars';
import { useLock } from '@/features/lock/lock-context';
import { ThemeProvider, useTheme, type FixedThemeName } from '@/ui/theme-context';

type FixedThemeProps = { name: FixedThemeName; inView?: boolean; children: ReactNode };

// A screen with the same colors in every theme. The system bars follow it while it is the one in
// view: a screen opened over it, and the lock, have their own. Its route also needs the
// background as its content style (`fixedBackgrounds`), for the time it takes to slide in.
export function FixedThemeScreen({ name, children }: Omit<FixedThemeProps, 'inView'>) {
  const { locked } = useLock();
  const inView = useIsFocused() && !locked;
  return (
    <FixedTheme name={name} inView={inView}>
      {children}
    </FixedTheme>
  );
}

// The same for what is not a route, such as the lock.
export function FixedTheme({ name, inView = true, children }: FixedThemeProps) {
  return (
    <ThemeProvider name={name}>
      <Bars inView={inView} />
      {children}
    </ThemeProvider>
  );
}

function Bars({ inView }: { inView: boolean }) {
  const { dark } = useTheme();
  const holdBars = use(SystemBarsContext);
  useEffect(() => (inView ? holdBars(dark) : undefined), [inView, holdBars, dark]);
  return null;
}
