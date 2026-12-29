import type { FilterRepository } from '@/data/filter-repository';
import type { EnableProblem } from '@/features/filter/app-filter';
import { filterStatusChanged } from '@/features/filter/filter-changes';
import type { RequestFailure } from '@/features/filter/use-filter-request';

// One failure, a new object for each, so that the same reason given twice is said twice.
export type Held<T> = { readonly failure: T };

// Why the last try failed. The screens hear of a change through filterStatusChanged.
export type LastFailure<T> = {
  // Null too when another screen than this one has shown it.
  current(screen: object): Held<T> | null;
  // Something is asked, or taken back: what failed before no longer applies. Gives what `end`
  // takes.
  begin(): number;
  // Ignored once something else has begun.
  end(turn: number, failure: T): void;
  // This screen has shown it: no other will.
  show(screen: object): void;
  // This screen is covered or left: what it showed is over.
  leave(screen: object): void;
  // No longer true.
  forget(): void;
};

type FilterFailures = {
  // Turning the filter on, or finishing to turn it off.
  readonly enabling: LastFailure<EnableProblem>;
  // Making a request to weaken the filter, or applying it, or turning Strict YouTube on.
  readonly request: LastFailure<RequestFailure>;
};

const failures = new WeakMap<FilterRepository, FilterFailures>();

// Held here and not in the screen that asked, which may be left before the answer: the next one in
// front that shows the filter then says it (use-last-failure.ts). In memory only, and one for each
// database opened, so that nothing of it is left after an erase, a restore or another launch.
export function filterFailures(repository: FilterRepository): FilterFailures {
  const known = failures.get(repository);
  if (known !== undefined) return known;
  const created: FilterFailures = { enabling: createLastFailure(), request: createLastFailure() };
  failures.set(repository, created);
  return created;
}

export function createLastFailure<T>(): LastFailure<T> {
  let held: Held<T> | null = null;
  let shownOn: object | null = null;
  let last = 0;

  function set(next: Held<T> | null) {
    if (next === held) return;
    held = next;
    shownOn = null;
    filterStatusChanged();
  }

  return {
    current: (screen) => (shownOn === null || shownOn === screen ? held : null),
    begin() {
      last += 1;
      set(null);
      return last;
    },
    end(turn, failure) {
      if (turn === last) set({ failure });
    },
    show(screen) {
      shownOn = screen;
    },
    leave(screen) {
      if (shownOn === screen) set(null);
    },
    forget: () => set(null),
  };
}
