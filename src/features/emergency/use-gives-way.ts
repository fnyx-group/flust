import { useNavigation, useRoute } from 'expo-router';
import { useEffect } from 'react';

import { registerUrge } from '@/features/emergency/open-urges';

// For a screen that a tap on the action of the icon can replace, since it was for an earlier urge: the
// urge screen, `openedAt` on the urge clock, once its countdown is over, and the calm screen after it,
// at any time. A new urge screen comes in front, with a visit of its own, and this one goes, wherever
// it is. What is over it, such as a note being written, stays, under the new one.
export function useGivesWay(openedAt: number | null): void {
  const { key } = useRoute();
  const navigation = useNavigation();
  useEffect(
    () =>
      registerUrge(key, {
        openedAt,
        replace() {
          const state = navigation.getState();
          if (state === undefined) return;
          const kept = state.routes.filter((route) => route.key !== key);
          const routes = [...kept, { name: 'emergency' }];
          navigation.dispatch({
            type: 'RESET',
            payload: { ...state, routes, index: routes.length - 1 },
            target: state.key,
          });
        },
      }),
    [key, navigation, openedAt],
  );
}
