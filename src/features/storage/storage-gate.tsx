import { useEffect, useState, type ReactNode } from 'react';

import { eraseFilter, storageService } from '@/data/native';
import type { Storage } from '@/data/open-storage';
import { useFirstScreenShown, useLaunchErasedNotice } from '@/features/errors/launch-context';
import { recordError } from '@/features/errors/report-error';
import { createAppEraseFlow } from '@/features/storage/app-erase-flow';
import { closeThenShow } from '@/features/storage/close-then-show';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import type { EraseStep } from '@/features/storage/erase-flow';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { FilterLeftScreen } from '@/features/storage/filter-left-screen';
import { ResetScreen } from '@/features/storage/reset-screen';
import { RetryScreen } from '@/features/storage/retry-screen';
import {
  EraseAllContext,
  ErasedNoticeContext,
  RestoreContext,
  StorageContext,
  StorageFailureContext,
} from '@/features/storage/storage-context';
import { createRestoreSwap, type RestoreStep } from '@/features/storage/restore-swap';
import { RestoringScreen } from '@/features/storage/restoring-screen';
import { failureScreen, type StorageFailure } from '@/features/storage/storage-failure';
import { pauseReminderSync } from '@/features/reminders/sync-requests';
import { succeedsInTime } from '@/lib/erase-steps';

type GateState =
  | { status: 'opening' }
  | { status: 'ready'; storage: Storage }
  | { status: 'failed'; failure: StorageFailure }
  | { status: 'erasing' }
  | { status: 'erase-failed' }
  // The data is gone and Apple's filter is not. Storage opens once the person has read it.
  | { status: 'filter-left' }
  | { status: 'restoring' };

// Renders its children only once storage is open. The splash screen stays up until then, and
// after that until SessionGate has loaded the first screen; a failure here hides it at once.
export function StorageGate({ children }: { children: ReactNode }) {
  const erasedNotice = useLaunchErasedNotice();
  // An erase that this launch finished may have left the filter: storage then waits.
  const [state, setState] = useState<GateState>(() => ({
    status: erasedNotice.filterLeft() ? 'filter-left' : 'opening',
  }));
  // Each number opens storage once, and 0 waits.
  const [attempt, setAttempt] = useState(() => (erasedNotice.filterLeft() ? 0 : 1));
  const firstScreenShown = useFirstScreenShown();
  const [eraseFlow] = useState(() =>
    createAppEraseFlow((step: EraseStep) => {
      if (step === 'erased' || step === 'filter-left') erasedNotice.mark(step);
      // The erasing screen stays until storage is open again, so nothing blank shows between.
      if (step === 'erased') setAttempt((count) => count + 1);
      else setState({ status: step });
    }),
  );

  const [restoreSwap] = useState(() =>
    createRestoreSwap({
      prepareRestore: (plain) => storageService.prepareRestore(plain),
      commitRestore: (storage) => storageService.commitRestore(storage),
      pauseReminders: pauseReminderSync,
      show: (step: RestoreStep) => {
        if (step === 'restoring') setState({ status: 'restoring' });
        // The restoring screen stays until storage is open again, on the restored data.
        else if (step === 'restored') setAttempt((count) => count + 1);
        // Storage is closed, but the data in use is still there: trying again opens it.
        else setState({ status: 'failed', failure: 'storage-unavailable' });
      },
    }),
  );

  useEffect(() => {
    if (attempt === 0) return;
    let active = true;
    // openStorage turns every error into a Result, so this never rejects.
    void storageService.open().then((result) => {
      if (!active) return;
      setState(
        result.ok
          ? { status: 'ready', storage: result.value }
          : { status: 'failed', failure: result.error },
      );
    });
    return () => {
      active = false;
    };
  }, [attempt]);

  // A failure screen is a first screen too: the launch went as far as it could.
  useEffect(() => {
    const { status } = state;
    if (status === 'failed' || status === 'erase-failed' || status === 'filter-left') {
      firstScreenShown();
    }
  }, [state, firstScreenShown]);

  useEffect(() => {
    if (state.status === 'failed') {
      void recordError(undefined, { kind: 'storage-failure', code: state.failure });
    }
  }, [state]);

  function openAsNew() {
    erasedNotice.filterLeftRead();
    retry();
  }

  function retry() {
    setState({ status: 'opening' });
    setAttempt((count) => count + 1);
  }

  function fail(storage: Storage, failure: StorageFailure) {
    if (restoreSwap.closing()) return;
    void closeThenShow(storage, failure, (shown) => setState({ status: 'failed', failure: shown }));
  }

  async function reset() {
    setState({ status: 'opening' });
    const result = await storageService.reset(null);
    if (!result.ok) {
      setState({ status: 'failed', failure: result.error });
      return;
    }
    // Not the whole erase flow: the error log stays, since it may say why the data could not be
    // read (docs/decisions/0029-local-error-log.md). Apple's store goes, as with any erase
    // (docs/decisions/0057-ios-content-filter.md), and one that stays is said, without keeping
    // flust from opening as new.
    if (await succeedsInTime(eraseFilter)) setAttempt((count) => count + 1);
    else setState({ status: 'filter-left' });
  }

  if (state.status === 'opening') return null;
  if (state.status === 'ready') {
    const { storage } = state;
    return (
      <StorageContext value={storage}>
        <StorageFailureContext value={(failure) => fail(storage, failure)}>
          <EraseAllContext value={() => void eraseFlow.eraseAll(storage)}>
            <RestoreContext value={(plain) => restoreSwap.restore(storage, plain)}>
              <ErasedNoticeContext value={erasedNotice}>{children}</ErasedNoticeContext>
            </RestoreContext>
          </EraseAllContext>
        </StorageFailureContext>
      </StorageContext>
    );
  }

  if (state.status === 'erasing') return <ErasingScreen />;
  if (state.status === 'filter-left') return <FilterLeftScreen onContinue={openAsNew} />;
  if (state.status === 'restoring') return <RestoringScreen />;
  if (state.status === 'erase-failed') {
    return <EraseFailedScreen onRetry={() => void eraseFlow.eraseWithoutStorage()} />;
  }

  const screen = failureScreen(state.failure);
  return screen.kind === 'reset' ? (
    <ResetScreen reason={screen.reason} onRetry={retry} onReset={() => void reset()} />
  ) : (
    <RetryScreen reason={screen.reason} onRetry={retry} />
  );
}
