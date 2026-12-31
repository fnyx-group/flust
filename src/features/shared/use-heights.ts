import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

export type Heights<Part extends string> = Partial<Record<Part, number>>;

// The heights of the parts of a screen, for a drawing that takes the room they leave. A part can gain or
// lose a pixel when the drawing changes size, since both its edges are rounded to pixels. Following
// that would change the drawing again, without end on some screens, so less than a point is left out.
export function useHeights<Part extends string>() {
  const [heights, setHeights] = useState<Heights<Part>>({});
  const record = useCallback((part: Part, height: number) => {
    setHeights((previous) => {
      const before = previous[part];
      if (before !== undefined && Math.abs(before - height) < 1) return previous;
      return { ...previous, [part]: height };
    });
  }, []);
  const measure = (part: Part) => (event: LayoutChangeEvent) =>
    record(part, event.nativeEvent.layout.height);
  return { heights, record, measure };
}
