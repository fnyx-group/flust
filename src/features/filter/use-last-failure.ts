import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { watchFilterStatus } from '@/features/filter/filter-changes';
import type { Held, LastFailure } from '@/features/filter/filter-failures';
import { announce } from '@/features/filter/use-announce-change';
import { isAway } from '@/features/filter/use-refresh-while-shown';
import { useLock } from '@/features/lock/lock-context';

// How long a screen shows a failure before the person counts as having seen it. A tap on a reminder
// covers the screen just after flust comes back or is unlocked, before anyone could read it.
export const SEEN_MS = 1000;

// The last failure, for the one screen that says it: the first that stays in front since it came,
// whichever asked. A screen covered by another stays mounted, and one keeps the focus while flust
// is locked or in the background: neither uses the failure up. Left too soon, it is said again.
// `shownNow` gives what the screen says of it now, or null, and `textOf` the words VoiceOver reads.
export function useLastFailure<T, Shown>(
  lastFailure: LastFailure<T>,
  shownNow: (failure: T) => Shown | null,
  textOf: (shown: Shown) => string,
): Shown | null {
  const focused = useIsFocused();
  const { locked } = useLock();
  const away = useAway();
  const [screen] = useState(() => ({}));
  const held = useSyncExternalStore(watchFilterStatus, () => lastFailure.current(screen));
  const shown = focused && held !== null ? shownNow(held.failure) : null;
  const text = shown === null ? null : textOf(shown);
  const read = useRef<{ held: Held<T>; text: string } | null>(null);

  useEffect(() => {
    if (held === null || text === null || locked || away) return;
    const timer = setTimeout(() => {
      lastFailure.show(screen);
      if (read.current?.held === held && read.current.text === text) return;
      read.current = { held, text };
      announce(text);
    }, SEEN_MS);
    return () => clearTimeout(timer);
  }, [lastFailure, screen, held, text, locked, away]);

  // Not in a cleanup: a failure seen on a screen that is gone is said by no other, and StrictMode
  // also cleans up a screen that stays.
  useEffect(() => {
    if (!focused) lastFailure.leave(screen);
  }, [lastFailure, screen, focused]);

  return shown;
}

function useAway(): boolean {
  const [away, setAway] = useState(() => isAway(AppState.currentState));
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAway(isAway(state)));
    return () => subscription.remove();
  }, []);
  return away;
}
