import { useEffect, useState, type ReactNode } from 'react';

import { storageService } from '@/data/native';
import type { Storage } from '@/data/open-storage';
import {
  useFirstScreenShown,
  useLaunchErasedNotice,
  useLaunchEraseFailed,
} from '@/features/errors/launch-context';
import { recordError } from '@/features/errors/report-error';
import { SafeModeScreen } from '@/features/errors/safe-mode-screen';
import { createAppEraseFlow } from '@/features/storage/app-erase-flow';
import { closeThenShow } from '@/features/storage/close-then-show';
import { EraseFailedScreen } from '@/features/storage/erase-failed-screen';
import type { EraseStep } from '@/features/storage/erase-flow';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { FilterLeftScreen } from '@/features/storage/filter-left-screen';
import { ResetScreen } from '@/features/storage/reset-screen';
import { RetryScreen } from '@/features/storage/retry-screen';
import {
  CheckBackupContext,
  EraseAllContext,
  ErasedNoticeContext,
  RestoreContext,
  StorageContext,
  StorageFailureContext,
} from '@/features/storage/storage-context';
import { createRestoreSwap, type RestoreStep } from '@/features/storage/restore-swap';
import { RestoringScreen } from '@/features/storage/restoring-screen';
import {
  failureScreen,
  mayNeverPass,
  type StorageFailure,
} from '@/features/storage/storage-failure';
import { pauseReminderSync } from '@/features/reminders/sync-requests';

type GateState =
  | { status: 'opening' }
  | { status: 'ready'; storage: Storage }
  | { status: 'failed'; failure: StorageFailure }
  | { status: 'safe-mode'; failure: StorageFailure }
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
  // The failure that the person last tried again from, until storage opens or everything is erased.
  // Only a press sets it, and it is not kept: after a relaunch, one retry that fails is enough.
  const [retriedFrom, setRetriedFrom] = useState<StorageFailure | null>(null);
  // Whether everything was erased and storage has not opened since.
  const [erased, setErased] = useState(() => erasedNotice.pending());
  const firstScreenShown = useFirstScreenShown();
  const onEraseFailed = useLaunchEraseFailed();
  const [eraseFlow] = useState(() => createAppEraseFlow(showErase));
  // The erase of data that cannot be read is the same as any other. Nothing else is within reach
  // there, so one that fails goes to the gate above, whose screen offers safe mode too.
  const [recoveryErase] = useState(() =>
    createAppEraseFlow((step) => (step === 'erase-failed' ? onEraseFailed() : showErase(step))),
  );

  const [restoreSwap] = useState(() =>
    createRestoreSwap({
      prepareRestore: (storage, plain) => storageService.prepareRestore(storage, plain),
      commitRestore: (storage) => storageService.commitRestore(storage),
      checkBackup: (storage, plain) => storageService.checkBackup(storage, plain),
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
      if (result.ok) {
        setRetriedFrom(null);
        setErased(false);
      }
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

  function showErase(step: EraseStep) {
    if (step === 'erased' || step === 'filter-left') {
      erasedNotice.mark(step);
      setRetriedFrom(null);
      setErased(true);
    }
    // The erasing screen stays until storage is open again, so nothing blank shows between.
    if (step === 'erased') setAttempt((count) => count + 1);
    else setState({ status: step });
  }

  function openAsNew() {
    erasedNotice.filterLeftRead();
    reopen();
  }

  function retry(failure: StorageFailure) {
    setRetriedFrom(failure);
    reopen();
  }

  // Storage may already be opening, when "Try again" was pressed in the same frame.
  function openSafeMode(failure: StorageFailure) {
    setState((current) =>
      current.status === 'failed' ? { status: 'safe-mode', failure } : current,
    );
  }

  function reopen() {
    setState({ status: 'opening' });
    setAttempt((count) => count + 1);
  }

  function fail(storage: Storage, failure: StorageFailure) {
    if (restoreSwap.closing()) return;
    void closeThenShow(storage, failure, (shown) => setState({ status: 'failed', failure: shown }));
  }

  if (state.status === 'opening') return null;
  if (state.status === 'ready') {
    const { storage } = state;
    return (
      <StorageContext value={storage}>
        <StorageFailureContext value={(failure) => fail(storage, failure)}>
          <EraseAllContext value={() => void eraseFlow.eraseAll(storage)}>
            <RestoreContext value={(plain) => restoreSwap.restore(storage, plain)}>
              <CheckBackupContext value={(plain) => restoreSwap.check(storage, plain)}>
                <ErasedNoticeContext value={erasedNotice}>{children}</ErasedNoticeContext>
              </CheckBackupContext>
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

  const { failure } = state;
  if (state.status === 'safe-mode') {
    return (
      <SafeModeScreen
        reason={erased ? 'unopened-as-new' : 'unopened'}
        onRetry={() => retry(failure)}
        onErased={showErase}
        onEraseFailed={onEraseFailed}
      />
    );
  }

  const screen = failureScreen(failure);
  if (screen.kind === 'reset') {
    return (
      <ResetScreen
        reason={screen.reason}
        onRetry={() => retry(failure)}
        onReset={() => void recoveryErase.eraseWithoutStorage()}
        erased={erased}
      />
    );
  }
  const stuck = mayNeverPass(failure) && retriedFrom !== null && mayNeverPass(retriedFrom);
  return (
    <RetryScreen
      reason={screen.reason}
      onRetry={() => retry(failure)}
      onSafeMode={stuck ? () => openSafeMode(failure) : undefined}
      retried={stuck}
      erased={erased}
    />
  );
}
