import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { eraseMarker } from '@/data/native';
import { SafeModeScreen } from '@/features/errors/safe-mode-screen';
import { createAppEraseFlow, eraseRunning } from '@/features/storage/app-erase-flow';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { finishPendingErase, type LaunchEraseStep } from '@/features/storage/launch-erase';
import { RetryScreen } from '@/features/storage/retry-screen';

type EraseGateProps = {
  // Told whether this launch has just finished an erase.
  children: (erased: boolean) => ReactNode;
};

// An erase that takes longer than this is shown, rather than kept behind the splash screen.
const SPLASH_LIMIT_MS = 2000;

// Above every other gate: until it knows that no erase is waiting, nothing is counted, read or
// opened. The splash screen stays up while it finishes an erase, and hides if that fails or takes
// long. Safe mode opens nothing either, so it stays within reach when the erase cannot finish.
export function EraseGate({ children }: EraseGateProps) {
  const [step, setStep] = useState<LaunchEraseStep | 'checking' | 'safe-mode'>('checking');
  const [flow] = useState(() => createAppEraseFlow(setStep));

  const check = useCallback(
    () =>
      finishPendingErase({
        marker: eraseMarker,
        running: eraseRunning,
        finish: flow.eraseWithoutStorage,
        show: setStep,
      }),
    [flow],
  );

  useEffect(() => {
    // finishPendingErase turns every failure into a step, so this never rejects.
    void check();
  }, [check]);

  useEffect(() => {
    if (step === 'erase-failed' || step === 'unknown') void SplashScreen.hideAsync();
    if (step !== 'erasing') return;
    const timer = setTimeout(() => void SplashScreen.hideAsync(), SPLASH_LIMIT_MS);
    return () => clearTimeout(timer);
  }, [step]);

  const openSafeMode = () => setStep('safe-mode');

  switch (step) {
    case 'checking':
      return null;
    case 'erasing':
      return <ErasingScreen />;
    case 'erase-failed':
      return (
        <EraseFailedScreen
          onRetry={() => void flow.eraseWithoutStorage()}
          onSafeMode={openSafeMode}
        />
      );
    case 'unknown':
      return (
        <RetryScreen
          reason="storage-unavailable"
          onRetry={() => void check()}
          onSafeMode={openSafeMode}
        />
      );
    case 'safe-mode':
      return (
        <SafeModeScreen
          reason="erase"
          onRetry={() => void check()}
          onErased={() => setStep('erased')}
        />
      );
    case 'clear':
      return children(false);
    case 'erased':
      return children(true);
  }
}
