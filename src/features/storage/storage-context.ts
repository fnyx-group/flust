import { createContext, use } from 'react';

import type { Storage } from '@/data/open-storage';
import type { CheckedBackup, RestoreError } from '@/data/restore-database';
import type { Result } from '@/domain/result';
import type { ErasedNotice } from '@/features/storage/erase-flow';
import type { StorageFailure } from '@/features/storage/storage-failure';

export const StorageContext = createContext<Storage | null>(null);

export const StorageFailureContext = createContext<((failure: StorageFailure) => void) | null>(
  null,
);

export const EraseAllContext = createContext<(() => void) | null>(null);

type Restore = (plain: Uint8Array) => Promise<Result<void, RestoreError>>;

export const RestoreContext = createContext<Restore | null>(null);

type CheckBackup = (plain: Uint8Array) => Promise<Result<CheckedBackup, RestoreError>>;

export const CheckBackupContext = createContext<CheckBackup | null>(null);

export const ErasedNoticeContext = createContext<ErasedNotice | null>(null);

// The opened storage and its repositories. Only available below StorageGate, which renders its
// children once storage is open.
export function useStorage(): Storage {
  const storage = use(StorageContext);
  if (storage === null) throw new Error('useStorage must be called below StorageGate.');
  return storage;
}

// A failure found after storage opened, such as a corrupted journey, goes back to StorageGate:
// it closes storage before showing the failure, since a reset needs storage closed.
export function useReportStorageFailure(): (failure: StorageFailure) => void {
  const report = use(StorageFailureContext);
  if (report === null) {
    throw new Error('useReportStorageFailure must be called below StorageGate.');
  }
  return report;
}

// Erases every piece of data and the key, then starts again from the onboarding. StorageGate does
// the work, since storage must be closed and every screen using it gone first.
export function useEraseAll(): () => void {
  const erase = use(EraseAllContext);
  if (erase === null) throw new Error('useEraseAll must be called below StorageGate.');
  return erase;
}

// Whether the screen showing now follows an erase, true once.
export function useErasedNotice(): ErasedNotice {
  const notice = use(ErasedNoticeContext);
  if (notice === null) throw new Error('useErasedNotice must be called below StorageGate.');
  return notice;
}

// Puts the decrypted content of a backup in place of every piece of data. StorageGate does the
// work, since storage must be closed and every screen using it gone first. Nothing changes until
// the content has been checked; once it resolves ok, the app opens on the restored data.
export function useRestore(): Restore {
  const restore = use(RestoreContext);
  if (restore === null) throw new Error('useRestore must be called below StorageGate.');
  return restore;
}

// Says whether the decrypted content of a backup could be restored, and changes nothing. StorageGate
// gives it, so that it does not run beside a restore asked for from the same mount of the app.
export function useCheckBackup(): CheckBackup {
  const check = use(CheckBackupContext);
  if (check === null) throw new Error('useCheckBackup must be called below StorageGate.');
  return check;
}
