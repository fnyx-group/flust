// An empty file written before everything is erased and removed only once everything is gone. A
// launch that finds it finishes the erase before it opens anything. `write` and `remove` reach the
// storage before they resolve. `exists` fails when it cannot tell, and never guesses.
export type EraseMarker = {
  write(): Promise<void>;
  exists(): Promise<boolean>;
  remove(): Promise<void>;
};
