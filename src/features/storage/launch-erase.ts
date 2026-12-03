import type { EraseMarker } from '@/data/erase-marker';
import type { EraseStep } from '@/features/storage/erase-flow';
import { succeedsInTime } from '@/lib/erase-steps';

// 'clear': no erase is waiting. 'unknown': the marker could not be read, so nothing may be opened,
// since it may have to go, nor erased, since the person may never have asked for it.
export type LaunchEraseStep = EraseStep | 'clear' | 'unknown';

type LaunchEraseDeps = {
  marker: Pick<EraseMarker, 'exists'>;
  // Whether an erase already runs in this process: Android can mount the app again during one.
  running: () => boolean;
  // The erase flow, which shows its own steps and waits for an erase that already runs.
  finish: () => Promise<void>;
  show: (step: 'clear' | 'unknown') => void;
};

// Runs before a launch opens anything. An erase that a crash, a restart or a failure cut short is
// finished here, and only then does the app start, as new. An erase that runs may not have written
// its marker yet, so it counts as much as the marker.
export async function finishPendingErase(deps: LaunchEraseDeps): Promise<void> {
  if (deps.running()) return deps.finish();
  let pending = false;
  const read = await succeedsInTime(async () => {
    pending = await deps.marker.exists();
  });
  if (pending || deps.running()) return deps.finish();
  deps.show(read ? 'clear' : 'unknown');
}
