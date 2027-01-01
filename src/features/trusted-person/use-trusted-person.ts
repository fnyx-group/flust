import { useCallback, useRef, useState } from 'react';

import type { StoredPerson } from '@/data/trusted-person-codec';
import type { TrustedPersonRepository } from '@/data/trusted-person-repository';
import type { TrustedPerson } from '@/domain/trusted-person';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';

type TrustedPersonState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly person: StoredPerson };

// Read again each time the screen comes into focus, as the reasons and plans are: someone added from
// the help shows there on return. A read that fails later leaves what is on the screen.
export function useTrustedPerson(repository: TrustedPersonRepository) {
  const [state, setState] = useState<TrustedPersonState>({ status: 'loading' });
  const latest = useRef(0);

  const load = useCallback(() => {
    const read = ++latest.current;
    void repository.load().then((result) => {
      if (read !== latest.current) return;
      setState((previous) => {
        if (result.ok) return { status: 'ready', person: result.value };
        return previous.status === 'ready' ? previous : { status: 'failed' };
      });
    });
    return () => {
      latest.current += 1;
    };
  }, [repository]);

  useFocusEffect(load);

  return {
    state,
    retry: () => {
      setState({ status: 'loading' });
      load();
    },
  };
}

// Nobody while storage has not answered, when it cannot be read, or when what it holds cannot be.
export function reachablePerson(state: TrustedPersonState): TrustedPerson | null {
  if (state.status !== 'ready' || state.person === 'unreadable') return null;
  return state.person;
}
