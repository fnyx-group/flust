import { useCallback, useState } from 'react';

import type { StatisticsRepository } from '@/data/statistics-repository';
import type { StatisticsFacts } from '@/domain/statistics';
import { useFocusRead } from '@/features/navigation/use-focus-read';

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

  const load = useFocusRead(
    useCallback(() => statistics.read(), [statistics]),
    useCallback((result) => {
      setState((previous) => {
        if (result.ok) return { status: 'ready', facts: result.value };
        return previous.status === 'ready' ? previous : { status: 'failed' };
      });
    }, []),
  );

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      load();
    },
  };
}
