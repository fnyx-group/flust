import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useLock } from '@/features/lock/lock-context';

// Reads a text that has just changed with VoiceOver, which has no live region. `key` says when the
// change is worth hearing, so a countdown is not read each minute, and is null until the first
// answer is known. That first answer is not read: it is on the screen already. `afterWait` reads it
// all the same when the screen has first shown that flust was still looking for it.
// Nothing is read over the lock screen: once unlocked, what shows then is read, if it has changed.
// Queued, since the focus often moves too, as when a system dialog closes.
export function useAnnounceChange(key: string | null, text: string, afterWait = false) {
  const { locked } = useLock();
  const heard = useRef(key);
  const waited = useRef(false);
  useEffect(() => {
    if (key === null) waited.current = true;
    if (locked || key === null || key === heard.current) return;
    const silent = heard.current === null && !(afterWait && waited.current);
    heard.current = key;
    if (silent || text === '' || Platform.OS !== 'ios') return;
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  }, [key, text, afterWait, locked]);
}
