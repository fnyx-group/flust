import { useMemo, useRef } from 'react';
import type { GestureResponderEvent, NativeTouchEvent, ViewProps } from 'react-native';

// Longer is a hold, and further is a drag or a scroll.
const MOST_MS = 400;
const MOST_POINTS = 10;

type Touches = Pick<ViewProps, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'>;

// In points, from the top left corner of the view.
type Place = { readonly x: number; readonly y: number };

type Down = Place & { readonly pageX: number; readonly pageY: number; readonly at: number };

// Measured on the screen and not in the view: a view that scrolls with the finger stays under it.
const isNear = (down: Down, { pageX, pageY }: NativeTouchEvent) =>
  Math.hypot(pageX - down.pageX, pageY - down.pageY) < MOST_POINTS;

// Tells a short tap with one finger from everything else. The view that gets these props only listens
// to the touches and never asks to answer them: a scroll starts on it as anywhere else. On Android, the
// scroll then takes the touch away; on iOS it may leave it, and the distance is what rules it out.
export function useShortTap(onTap: (place: Place) => void): Touches {
  const down = useRef<Down | null>(null);
  return useMemo(
    () => ({
      onTouchStart: ({ nativeEvent }: GestureResponderEvent) => {
        const { locationX, locationY, pageX, pageY, timestamp, touches } = nativeEvent;
        down.current =
          touches.length > 1 ? null : { x: locationX, y: locationY, pageX, pageY, at: timestamp };
      },
      onTouchMove: ({ nativeEvent }: GestureResponderEvent) => {
        if (down.current !== null && !isNear(down.current, nativeEvent)) down.current = null;
      },
      onTouchEnd: ({ nativeEvent }: GestureResponderEvent) => {
        const from = down.current;
        down.current = null;
        // On iOS, a second finger that came down next to the view only shows here, still on the screen.
        if (nativeEvent.touches.length > 0) return;
        if (from === null || !isNear(from, nativeEvent)) return;
        if (nativeEvent.timestamp - from.at < MOST_MS) onTap({ x: from.x, y: from.y });
      },
      onTouchCancel: () => {
        down.current = null;
      },
    }),
    [onTap],
  );
}
