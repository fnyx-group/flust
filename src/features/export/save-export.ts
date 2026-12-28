import { Platform } from 'react-native';

import type { FileDialogs, SaveOutcome } from '@/data/native/backup-native-types';
import type { LockApi } from '@/features/lock/lock-context';

// 'locked' too when flust is left before the write, whether or not it had locked by then.
// 'empty-file-left' is the same, when the empty file of the dialog may not have been deleted.
export type SavedExport = SaveOutcome | 'locked' | 'empty-file-left';

type Dialogs = Pick<FileDialogs, 'saveAs' | 'chooseExport' | 'writeExport' | 'discardExport'>;

// The export is in clear, and on Android its dialog is a screen of another app, where whoever holds a
// phone left behind can still finish the save. So the place is chosen first, and the file is written
// only once flust is open in front: after the unlock when it locked meanwhile. When no unlock comes,
// nothing is written. On iOS the dialog shows inside flust, which closes it when it locks.
export async function saveExport(
  dialogs: Dialogs,
  lock: Pick<LockApi, 'withFileDialog' | 'whenOpen'>,
  name: string,
  file: Uint8Array,
): Promise<SavedExport> {
  if (Platform.OS !== 'android') {
    return lock.withFileDialog(() => dialogs.saveAs(name, file, 'export'));
  }
  const chosen = await lock.withFileDialog(() => dialogs.chooseExport(name));
  if (chosen === 'locked') return 'locked';
  if (!chosen) return { saved: false };
  if (await lock.whenOpen()) return dialogs.writeExport(file);
  const nothingLeft = await dialogs.discardExport().catch(() => false);
  return nothingLeft ? 'locked' : 'empty-file-left';
}
