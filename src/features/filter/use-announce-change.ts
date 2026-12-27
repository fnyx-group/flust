import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useLock } from '@/features/lock/lock-context';

// Reads a text that has just changed with VoiceOver, which has no live region. `key` says when the
// change is worth hearing, so a countdown is not read each minute, and is null until the first
// answer is known. That first answer is not read: it is on the screen already. `afterWait` reads it
// all the same when the screen has first shown that flust was still looking for it.
// Nothing is read over the lock screen or another screen: once this one is back in front, what shows
// then is read, if it has changed.
//
// `onAndroid` reads it with TalkBack too, for a text that no live region holds: one that has just
// appeared is not read reliably.
export function useAnnounceChange(
  key: string | null,
  text: string,
  { afterWait = false, onAndroid = false }: { afterWait?: boolean; onAndroid?: boolean } = {},
) {
  const { locked } = useLock();
  const focused = useIsFocused();
  const heard = useRef(key);
  const waited = useRef(false);
  useEffect(() => {
    if (key === null) waited.current = true;
    if (locked || !focused || key === null || key === heard.current) return;
    const silent = heard.current === null && !(afterWait && waited.current);
    heard.current = key;
    if (!silent) announce(text, onAndroid);
  }, [key, text, afterWait, onAndroid, locked, focused]);
}

// Queued, since the focus often moves too, as when a system dialog closes.
export function announce(text: string, onAndroid = false) {
  if (text === '' || (Platform.OS !== 'ios' && !onAndroid)) return;
  AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
}
