import { useEffect } from 'react';

// The second tap of a double tap comes 200 to 300 ms after the first. Someone who reads what has
// just come, and then taps it, takes longer than this.
const LATE_TAP_MS = 400;

let cameAt = -Infinity;

// To call when something comes to the screen, or leaves it and uncovers what was under it.
export function ignoreLateTaps(): void {
  cameAt = performance.now();
}

// Whether a tap that begins now is meant for what was there a moment ago (src/ui/pressable.tsx).
// `since` is when one control came, for one that comes alone.
export function isLateTap(since = cameAt): boolean {
  return performance.now() - since < LATE_TAP_MS;
}

// The same as `what` changes in place: the step of a screen, or whether a sheet is open. Something
// that is not there, `false`, neither comes nor goes.
export function useIgnoreLateTaps(what: string | boolean): void {
  useEffect(() => {
    if (what === false) return undefined;
    ignoreLateTaps();
    return ignoreLateTaps;
  }, [what]);
}
