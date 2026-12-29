import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect } from 'react';

// Its own, since the development build of Expo keeps the screen on under another tag.
const TAG = 'breathing';

// Holds back the phone's own sleep while `on`, and gives it back in every other case: when it turns
// false, and when the component goes away, by a way out or an error. A phone that refuses keeps its
// usual sleep: the breathing goes on without it.
export function useKeepScreenOn(on: boolean): void {
  useEffect(() => {
    if (!on) return;
    activateKeepAwakeAsync(TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(TAG).catch(() => undefined);
    };
  }, [on]);
}
