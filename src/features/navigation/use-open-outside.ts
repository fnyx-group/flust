import { useRootNavigationState, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';

import { isUrgeOver, replaceUrge } from '@/features/emergency/open-urges';
import {
  toUrgeScreen,
  URGE_ROUTE,
  type OpenScreen,
  type OutsideRoute,
} from '@/features/navigation/outside-route';

// Opens a screen asked for from outside flust, over whatever is open, which stays as it was.
export function useOpenOutside(): (route: OutsideRoute) => void {
  const router = useRouter();
  const root = useRootNavigationState();
  const screens = useRef<readonly OpenScreen[]>([]);
  useEffect(() => {
    // One route holds the root layout, whose stack holds the screens.
    screens.current =
      root.routes.at(-1)?.state?.routes.map(({ key = '', name }) => ({ key, name })) ?? [];
  }, [root]);

  return useCallback(
    (route) => {
      if (route !== URGE_ROUTE) {
        router.navigate(route);
        return;
      }
      const way = toUrgeScreen(screens.current, isUrgeOver);
      if (way.kind === 'stay') return;
      Keyboard.dismiss();
      if (way.kind === 'replace') replaceUrge(way.key);
      else if (way.kind === 'open') router.navigate(route);
      else router.dismissTo(route);
    },
    [router],
  );
}
