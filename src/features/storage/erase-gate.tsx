import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { eraseMarker } from '@/data/native';
import { createAppEraseFlow } from '@/features/storage/app-erase-flow';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { finishPendingErase, type LaunchEraseStep } from '@/features/storage/launch-erase';
import { RetryScreen } from '@/features/storage/retry-screen';

type EraseGateProps = {
  // Told whether this launch has just finished an erase.
  children: (erased: boolean) => ReactNode;
};

// Above every other gate: until it knows that no erase is waiting, nothing is counted, read or
// opened. The splash screen stays up while it finishes an erase, and hides only if that fails.
export function EraseGate({ children }: EraseGateProps) {
  const [step, setStep] = useState<LaunchEraseStep | 'checking'>('checking');
  const [flow] = useState(() => createAppEraseFlow(setStep));

  const check = useCallback(
    () =>
      finishPendingErase({ marker: eraseMarker, finish: flow.eraseWithoutStorage, show: setStep }),
    [flow],
  );

  useEffect(() => {
    // finishPendingErase turns every failure into a step, so this never rejects.
    void check();
  }, [check]);

  useEffect(() => {
    if (step === 'erase-failed' || step === 'unknown') void SplashScreen.hideAsync();
  }, [step]);

  switch (step) {
    case 'checking':
      return null;
    case 'erasing':
      return <ErasingScreen />;
    case 'erase-failed':
      return <EraseFailedScreen onRetry={() => void flow.eraseWithoutStorage()} />;
    case 'unknown':
      return <RetryScreen reason="storage-unavailable" onRetry={() => void check()} />;
    case 'clear':
      return children(false);
    case 'erased':
      return children(true);
  }
}
