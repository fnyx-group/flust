import type { ReactNode } from 'react';

import { FixedThemeScreen } from '@/features/appearance/fixed-theme-screen';

// A screen that is dark in every theme.
export function NightScreen({ children }: { children: ReactNode }) {
  return <FixedThemeScreen name="dark">{children}</FixedThemeScreen>;
}
