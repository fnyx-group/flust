import { useCallback, useRef, useState } from 'react';

import type { StatisticsRepository } from '@/data/statistics-repository';
import type { StatisticsFacts } from '@/domain/statistics';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';

export type FactsState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly facts: StatisticsFacts };

// Read again each time the screen comes into focus, so a check-in or a lapse logged from a
// notification over it shows on return. Facts already on screen stay when reading again fails,
// since they are most likely still right. Only the latest read may land.
export function useStatisticsFacts(statistics: StatisticsRepository): {
  state: FactsState;
  retry: () => void;
} {
  const [state, setState] = useState<FactsState>({ status: 'loading' });
  const cancelRead = useRef<(() => void) | null>(null);

  const load = useCallback(() => {
    cancelRead.current?.();
    let active = true;
    const cancel = () => {
      active = false;
    };
    cancelRead.current = cancel;
    void statistics.read().then((result) => {
      if (!active) return;
      setState((previous) => {
        if (result.ok) return { status: 'ready', facts: result.value };
        return previous.status === 'ready' ? previous : { status: 'failed' };
      });
    });
    return cancel;
  }, [statistics]);

  useFocusEffect(load);

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      load();
    },
  };
}
