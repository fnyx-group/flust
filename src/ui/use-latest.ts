import { useLayoutEffect, useRef, type RefObject } from 'react';

// The value a handler starts from, when the next one depends on it: several taps can come before the
// first one is drawn. The handler moves it forward itself, and each new value that is drawn takes
// its place. Name what it gives with Ref at the end, for the lint to know it.
export function useLatest<T>(value: T): RefObject<T> {
  const latestRef = useRef(value);
  useLayoutEffect(() => {
    latestRef.current = value;
  }, [value]);
  return latestRef;
}
