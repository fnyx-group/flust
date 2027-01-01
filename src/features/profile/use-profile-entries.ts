import { useCallback, useState } from 'react';

import type { ProfileEntries, ProfileRepository } from '@/data/profile-repository';
import { useFocusRead } from '@/features/navigation/use-focus-read';

export type EntriesState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly entries: ProfileEntries };

// Read again each time the screen comes into focus, so a reason or a plan saved on its own screen
// shows on return. What is on screen stays while it reloads, and stays if reading again fails:
// it is most likely still right. Only the latest read may land.
export function useProfileEntries(profile: ProfileRepository) {
  const [state, setState] = useState<EntriesState>({ status: 'loading' });

  const load = useFocusRead(
    useCallback(() => profile.loadEntries(), [profile]),
    useCallback((result) => {
      setState((previous) => {
        if (result.ok) return { status: 'ready', entries: result.value };
        return previous.status === 'ready' ? previous : { status: 'failed' };
      });
    }, []),
  );

  return {
    state,
    // For changes made on the screen itself, such as the risk moments, without reading again.
    update: (change: (entries: ProfileEntries) => ProfileEntries) =>
      setState((previous) =>
        previous.status === 'ready' ? { ...previous, entries: change(previous.entries) } : previous,
      ),
    retry: () => {
      setState({ status: 'loading' });
      load();
    },
  };
}
