import { createContext, use, useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useOverlaysHidden } from '@/ui/overlays';

const InPlaceContext = createContext<'no' | 'maybe-first' | 'opened'>('no');

// Around what takes the place of another screen without a navigation: a step of the onboarding, a
// message, what safe mode opens, an exercise. The system moves a screen reader to a screen that
// opens, but says nothing of a content that changes: the button just pressed goes away and the reader
// is left with no place. The title of what has come is then read. `opened` when a tap brought it: its
// first title is then read too, even if no title has shown since the launch.
export function InPlace({ opened = false, children }: { opened?: boolean; children: ReactNode }) {
  return <InPlaceContext value={opened ? 'opened' : 'maybe-first'}>{children}</InPlaceContext>;
}

// Whether a title has shown since the launch. The first one is not read: the system moves to it.
let titleShown = false;

// Queued on iOS, where the reader may still be saying the button that was pressed or the place it
// lands on. Android queues it by itself. Nothing is read over the lock screen: it would tell whoever
// holds the phone what was being done.
export function useAnnounceInPlace(title: string, announced: boolean): void {
  const inPlace = use(InPlaceContext);
  const locked = useOverlaysHidden();
  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (!announced || locked || heard.current === title) return;
    heard.current = title;
    if (inPlace === 'opened' || (inPlace === 'maybe-first' && titleShown)) {
      AccessibilityInfo.announceForAccessibilityWithOptions(title, { queue: true });
    }
    titleShown = true;
  }, [title, announced, inPlace, locked]);
}
