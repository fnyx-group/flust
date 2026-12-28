import { createContext, use, useEffect, useRef, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { useOverlaysHidden } from '@/ui/overlays';

const InPlaceContext = createContext(false);

// Around what takes the place of another screen without a navigation: a step of the onboarding, a
// message, what safe mode opens. The system moves a screen reader to a screen that opens, but says
// nothing of a content that changes: the button just pressed goes away and the reader is left with
// no place. The title of what has come is then read.
export function InPlace({ children }: { children: ReactNode }) {
  return <InPlaceContext value={true}>{children}</InPlaceContext>;
}

// Whether a title has shown since the launch. The first one is not read: the system moves to it.
let titleShown = false;

// Queued on iOS, where the reader may still be saying the button that was pressed or the place it
// lands on. Android queues it by itself. Nothing is read over the lock screen: it would tell whoever
// holds the phone what was being done.
export function useAnnounceInPlace(title: string, ofScreen: boolean): void {
  const inPlace = use(InPlaceContext);
  const locked = useOverlaysHidden();
  const heard = useRef<string | null>(null);
  useEffect(() => {
    if (!ofScreen || locked || heard.current === title) return;
    heard.current = title;
    if (inPlace && titleShown) {
      AccessibilityInfo.announceForAccessibilityWithOptions(title, { queue: true });
    }
    titleShown = true;
  }, [title, ofScreen, inPlace, locked]);
}
