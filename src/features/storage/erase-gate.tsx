import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState, type ReactNode } from 'react';

import { eraseMarker } from '@/data/native';
import { SafeModeScreen } from '@/features/errors/safe-mode-screen';
import {
  createAppEraseFlow,
  eraseRunning,
  eraseUnfinished,
} from '@/features/storage/app-erase-flow';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import type { Erased } from '@/features/storage/erase-flow';
import { createLaunchCheck, type LaunchEraseStep } from '@/features/storage/launch-erase';
import { RetryScreen } from '@/features/storage/retry-screen';

type EraseGateProps = {
  // Told how the erase that this launch has just finished ended, or null when there was none.
  // `onEraseFailed` gives the failure of an erase back to this gate, the one that looks for an
  // unfinished erase before anything opens.
  children: (erased: Erased | null, onEraseFailed: () => void) => ReactNode;
};

type GateStep = LaunchEraseStep | 'checking' | 'safe-mode-unfinished' | 'safe-mode-unchecked';

// An erase that takes longer than this is shown, rather than kept behind the splash screen.
const SPLASH_LIMIT_MS = 2000;

// Above every other gate: until it knows that no erase is waiting, nothing is counted, read or
// opened. The splash screen stays up while it finishes an erase, and hides if that fails or takes
// long. Safe mode opens nothing either, so it stays within reach when the erase cannot finish.
export function EraseGate({ children }: EraseGateProps) {
  const [step, setStep] = useState<GateStep>('checking');
  const [flow] = useState(() => createAppEraseFlow(setStep));
  const [launch] = useState(() =>
    createLaunchCheck({
      marker: eraseMarker,
      running: eraseRunning,
      unfinished: eraseUnfinished,
      finish: flow.eraseWithoutStorage,
      show: setStep,
    }),
  );

  useEffect(() => {
    // A check turns every failure into a step, so this never rejects.
    void launch.check();
  }, [launch]);

  useEffect(() => {
    if (step === 'erase-failed' || step === 'unknown') void SplashScreen.hideAsync();
    if (step !== 'erasing') return;
    const timer = setTimeout(() => void SplashScreen.hideAsync(), SPLASH_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [step]);

  function openSafeMode(reason: 'unfinished' | 'unchecked') {
    launch.cancel();
    setStep(`safe-mode-${reason}`);
  }

  const onEraseFailed = () => setStep('erase-failed');

  const safeMode = (reason: 'unfinished' | 'unchecked') => (
    <SafeModeScreen
      reason={reason}
      onRetry={() => void launch.check()}
      onNavigate={launch.cancel}
      onErased={setStep}
      onEraseFailed={onEraseFailed}
    />
  );

  switch (step) {
    case 'checking':
      return null;
    case 'erasing':
      return <ErasingScreen />;
    case 'erase-failed':
      return (
        <EraseFailedScreen
          onRetry={() => void flow.eraseWithoutStorage()}
          onSafeMode={() => openSafeMode('unfinished')}
        />
      );
    case 'unknown':
      return (
        <RetryScreen
          reason="storage-unavailable"
          onRetry={() => void launch.check()}
          onSafeMode={() => openSafeMode('unchecked')}
          onHelp={launch.cancel}
        />
      );
    case 'safe-mode-unfinished':
      return safeMode('unfinished');
    case 'safe-mode-unchecked':
      return safeMode('unchecked');
    case 'clear':
      return children(null, onEraseFailed);
    case 'erased':
    case 'filter-left':
      return children(step, onEraseFailed);
  }
}
