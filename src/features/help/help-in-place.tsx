import { Component, useEffect, useRef, type ReactNode } from 'react';
import { BackHandler } from 'react-native';

import { recordError } from '@/features/errors/report-error';
import { HelpView } from '@/features/help/help-view';
import { PlainHelp } from '@/features/help/plain-help';
import { InPlace } from '@/ui/in-place';

type HelpInPlaceProps = {
  onBack: () => void;
  // False under another screen, whose own back button must keep working.
  inView?: boolean;
};

// The help numbers in the place of a screen that has no navigation to open them with, or must not
// use it: the lock screen and the screens of a failure. Nothing on it leads into flust, and going
// back, by its button or the one of Android, returns to that screen.
export function HelpInPlace({ onBack, inView = true }: HelpInPlaceProps) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  // Android asks the last to listen first: this comes before the lock, which holds the button.
  useEffect(() => {
    if (!inView) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      latest.current();
      return true;
    });
    return () => subscription.remove();
  }, [inView]);

  return (
    <InPlace>
      <HelpBoundary fallback={<PlainHelp onBack={onBack} />}>
        <HelpView onBack={onBack} />
      </HelpBoundary>
    </InPlace>
  );
}

type HelpBoundaryProps = { fallback: ReactNode; children: ReactNode };

// What made another screen fail may fail here too: the numbers then show without it.
class HelpBoundary extends Component<HelpBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    void recordError(error, { kind: 'render', route: null });
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
