import { useCallback, useState } from 'react';

import type { Result } from '@/domain/result';
import { useFocusRead } from '@/features/navigation/use-focus-read';

// `refreshFailures` counts the reads that failed in a row while a value was already on screen: it
// stays, since it is most likely still right, and the screen can say that it may be out of date.
export type KeptRead<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly value: T; readonly refreshFailures: number };

// Reads each time the screen comes into focus, so what was saved on another screen shows on return,
// and keeps what is on screen meanwhile. Only the latest read may land (use-focus-read.ts). Give it
// a callback from useCallback: another one reads again.
export function useKeptRead<T>(read: () => Promise<Result<T, unknown>>) {
  const [state, setState] = useState<KeptRead<T>>({ status: 'loading' });

  const load = useFocusRead(
    read,
    useCallback((result: Result<T, unknown>) => {
      setState((previous) => {
        if (result.ok) return { status: 'ready', value: result.value, refreshFailures: 0 };
        return previous.status === 'ready'
          ? { ...previous, refreshFailures: previous.refreshFailures + 1 }
          : { status: 'failed' };
      });
    }, []),
  );

  return {
    state,
    // For changes made on the screen itself, such as the risk moments, without reading again.
    update: (change: (value: T) => T) =>
      setState((previous) =>
        previous.status === 'ready' ? { ...previous, value: change(previous.value) } : previous,
      ),
    retry: () => {
      setState((previous) => (previous.status === 'failed' ? { status: 'loading' } : previous));
      load();
    },
  };
}
