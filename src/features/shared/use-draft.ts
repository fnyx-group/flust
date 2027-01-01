import { useState } from 'react';

import { useLatest } from '@/ui/use-latest';

// The answers a screen holds until they are saved. Several taps can come before the first one is
// drawn: `draft` is what the screen shows, a change starts from the latest answers, and a save reads
// them with `latest`.
export function useDraft<T>(initial: T | (() => T)) {
  const [draft, setDraft] = useState(initial);
  const draftRef = useLatest(draft);

  return {
    draft,
    latest: () => draftRef.current,
    change(next: (latest: T) => T): T {
      const changed = next(draftRef.current);
      draftRef.current = changed;
      setDraft(() => changed);
      return changed;
    },
  };
}
