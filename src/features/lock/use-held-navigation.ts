import { useEffect } from 'react';

import { onReleased, takeHeld } from '@/features/lock/held-navigation';
import { useOpenOutside } from '@/features/navigation/use-open-outside';

// Goes where a tap on a notification or on the action of the icon asked while the app was locked, once
// it is unlocked. Only the current root takes the route (useCurrentRoot), so one that is unmounting
// never loses it.
export function useHeldNavigation(isCurrentRoot: () => boolean): void {
  const open = useOpenOutside();
  useEffect(
    () =>
      onReleased(() => {
        if (!isCurrentRoot()) return;
        const route = takeHeld();
        if (route !== null) open(route);
      }),
    [open, isCurrentRoot],
  );
}
