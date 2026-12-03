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
  // Whether a step of an erase that has ended is still going in this process.
  unfinished: () => boolean;
  // The erase flow, which shows its own steps and waits for an erase that already runs.
  finish: () => Promise<void>;
  show: (step: 'clear' | 'unknown') => void;
};

// Runs before a launch opens anything. An erase that a crash, a restart or a failure cut short is
// finished here, and only then does the app start, as new. An erase that runs may not have written
// its marker yet, so it counts as much as the marker. A step that is late may still write that
// marker, so nothing opens before it has settled, and the marker is then looked for again.
//
// Only the latest check counts: a slow one must not replace the screen shown since.
export function createLaunchCheck(deps: LaunchEraseDeps) {
  let latest = 0;

  return {
    async check(): Promise<void> {
      latest += 1;
      const own = latest;
      if (deps.running()) return deps.finish();
      // Read before the marker: a step that settles during the read may have just written it.
      const unfinished = deps.unfinished();
      let pending = false;
      const read = await succeedsInTime(async () => {
        pending = await deps.marker.exists();
      });
      if (own !== latest) return;
      if (pending || deps.running()) return deps.finish();
      deps.show(read && !unfinished && !deps.unfinished() ? 'clear' : 'unknown');
    },
    cancel(): void {
      latest += 1;
    },
  };
}
