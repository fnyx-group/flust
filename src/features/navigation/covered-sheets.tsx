import { useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';

import { OverlaysHiddenContext, useOverlaysHidden } from '@/ui/overlays';

// How long the sheets of a screen wait once it is in front again. After an unlock, the screen held
// meanwhile opens a moment later: a sheet that had begun to come back would stay over it.
const COME_BACK_AFTER_MS = 100;

// Around each screen of the root stack. A sheet is a native window, above every screen: it closes
// while another screen is over its own, such as the urge screen opened from the icon, and comes back
// with its state, as under the lock.
export function CoveredSheets({ children }: { children: ReactNode }) {
  const locked = useOverlaysHidden();
  const inFront = useIsFocused();
  const covered = locked || !inFront;
  const [hidden, setHidden] = useState(covered);
  if (covered && !hidden) setHidden(true);

  useEffect(() => {
    if (covered || !hidden) return;
    const timer = setTimeout(() => setHidden(false), COME_BACK_AFTER_MS);
    return () => clearTimeout(timer);
  }, [covered, hidden]);

  return <OverlaysHiddenContext value={covered || hidden}>{children}</OverlaysHiddenContext>;
}
