import { useIsFocused } from 'expo-router';
import { useEffect, type EffectCallback } from 'react';

// Runs `effect` while the screen is in front, and its cleanup once it no longer is. Give it a
// callback from useCallback: another one runs the effect again.
//
// The hook of the same name in expo-router 58.1 listens to the focus event one render after the
// screen mounts, and asks a state that may be late whether the screen is in front. When the
// onboarding ends, home mounts, the event goes out before the hook listens, and the state still
// names the onboarding: the effect did not run until the next change of screen. useIsFocused comes
// from what is drawn, so there is no event to miss.
export function useFocusEffect(effect: EffectCallback): void {
  const focused = useIsFocused();
  useEffect(() => {
    if (focused) return effect();
  }, [focused, effect]);
}
