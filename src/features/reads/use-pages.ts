import { useRef, useState } from 'react';
import {
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { useReduceMotion } from '@/features/shared/use-reduce-motion';
import { useIgnoreLateTaps } from '@/ui/late-taps';

type Scrolled = NativeSyntheticEvent<NativeScrollEvent>;

// Pages side by side in a scroll, each as wide as it: which one is in view, and what the scroll needs.
// A swipe turns them, and so does `turnTo`, for a button.
export function usePages(count: number) {
  const window = useWindowDimensions();
  // The size of the scroll. Beside a notch it is narrower than the window, and it stops at its own
  // width. Until it is measured, the first page is as wide as the window.
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const width = measured.width > 0 ? measured.width : window.width;
  const still = useReduceMotion() !== false;
  const scroll = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  // Where the scroll was last seen.
  const at = useRef(0);
  // The page that the scroll is on its way to, asked by a button or kept through a change of width:
  // where it goes by until then is not what the person turned to.
  const asked = useRef<number | null>(null);
  // The button that turns the pages ends by closing the screen.
  useIgnoreLateTaps(String(page));

  function reachedBy({ nativeEvent }: Scrolled): number {
    at.current = nativeEvent.contentOffset.x;
    return Math.min(count - 1, Math.max(0, Math.round(at.current / width)));
  }

  function follow(event: Scrolled) {
    const reached = reachedBy(event);
    if (asked.current !== null && asked.current !== reached) return;
    asked.current = null;
    setPage(reached);
  }

  // A slide can be stopped before the page that a button has asked for.
  function settle(event: Scrolled) {
    asked.current = null;
    setPage(reachedBy(event));
  }

  function turnTo(next: number) {
    asked.current = next;
    setPage(next);
    scroll.current?.scrollTo({ x: next * width, animated: !still });
  }

  // The narrower pages can push the scroll back, to a place that is the one of another page.
  function measure({ nativeEvent }: LayoutChangeEvent) {
    const { width: wide, height } = nativeEvent.layout;
    if (wide !== width && page > 0) asked.current = page;
    setMeasured({ width: wide, height });
  }

  // The pages have their new width: the same one comes back in view, unless it already is.
  function align() {
    const x = page * width;
    asked.current = Math.abs(at.current - x) < 1 ? null : page;
    if (asked.current !== null) scroll.current?.scrollTo({ x, animated: false });
  }

  const pager = {
    ref: scroll,
    horizontal: true,
    pagingEnabled: true,
    scrollEventThrottle: 16,
    onLayout: measure,
    onScroll: follow,
    onScrollBeginDrag: () => {
      asked.current = null;
    },
    onMomentumScrollEnd: settle,
    onContentSizeChange: align,
  } as const;
  return { page, width, height: measured.height, turnTo, pager };
}
