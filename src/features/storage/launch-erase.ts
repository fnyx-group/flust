import type { EraseMarker } from '@/data/erase-marker';
import type { EraseStep } from '@/features/storage/erase-flow';

// 'clear': no erase is waiting. 'unknown': the marker could not be read, so nothing may be opened,
// since it may have to go, nor erased, since the person may never have asked for it.
export type LaunchEraseStep = EraseStep | 'clear' | 'unknown';

type LaunchEraseDeps = {
  marker: Pick<EraseMarker, 'exists'>;
  // The erase flow, which shows its own steps.
  finish: () => Promise<void>;
  show: (step: 'clear' | 'unknown') => void;
};

// Runs before a launch opens anything. An erase that a crash, a restart or a failure cut short is
// finished here, and only then does the app start, as new.
export async function finishPendingErase({ marker, finish, show }: LaunchEraseDeps): Promise<void> {
  let pending: boolean;
  try {
    pending = await marker.exists();
  } catch {
    show('unknown');
    return;
  }
  if (pending) await finish();
  else show('clear');
}
