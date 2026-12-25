import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';

import { launchGuard } from '@/data/native';
import type { LaunchMode } from '@/data/launch-guard';
import { LaunchContext } from '@/features/errors/launch-context';
import { createLaunchSession } from '@/features/errors/launch-session';
import { SafeModeScreen } from '@/features/errors/safe-mode-screen';
import { createErasedNotice, type Erased } from '@/features/storage/erase-flow';

type LaunchGateProps = {
  // How the erase that this launch has just finished ended, which the next screen then says.
  erased: Erased | null;
  // An erase asked for in safe mode failed: EraseGate takes over, since the app must not open on what
  // is left.
  onEraseFailed: () => void;
  children: ReactNode;
};

type LaunchState = { status: 'checking' } | { status: LaunchMode };

// Counts the launch before storage opens, and opens safe mode after two launches in a row that
// never reached a first screen. The first screen to show, whichever gate draws it, hides the
// splash screen and marks the launch as finished.
export function LaunchGate({ erased, onEraseFailed, children }: LaunchGateProps) {
  const [state, setState] = useState<LaunchState>({ status: 'checking' });
  const [launch] = useState(() =>
    createLaunchSession({
      guard: launchGuard,
      hideSplash: () => void SplashScreen.hideAsync(),
      erasedNotice: createErasedNotice(erased),
    }),
  );

  useEffect(() => {
    let active = true;
    // The guard counts an unreadable or unwritable file as a normal launch, so this never rejects.
    void launch.begin().then((mode) => {
      if (active) setState({ status: mode });
    });
    return () => {
      active = false;
    };
  }, [launch]);

  useEffect(() => {
    if (state.status === 'safe-mode') void SplashScreen.hideAsync();
  }, [state.status]);

  if (state.status === 'checking') return null;
  if (state.status === 'safe-mode') {
    return (
      <SafeModeScreen
        reason="launch"
        onRetry={() => setState({ status: 'normal' })}
        onErased={(end) => setState({ status: launch.erasedFromSafeMode(end) })}
        onEraseFailed={onEraseFailed}
      />
    );
  }
  return <LaunchContext value={{ ...launch, onEraseFailed }}>{children}</LaunchContext>;
}
