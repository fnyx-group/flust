import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import { useLock } from '@/features/lock/lock-context';

// Reads a notice with VoiceOver when it shows, since iOS has no live regions. One that comes while
// flust is locked waits for the unlock: read over the lock screen, it would tell whoever holds the
// phone what was being done. Queued, since the focus moves as the lock screen goes.
export function useAnnounceNotice(text: string | null) {
  const { locked } = useLock();
  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (text === null) heard.current = null;
    if (text === null || locked || heard.current === text || Platform.OS !== 'ios') return;
    heard.current = text;
    AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  }, [text, locked]);
}
