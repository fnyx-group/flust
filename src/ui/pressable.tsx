import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, type GestureResponderEvent, type PressableProps } from 'react-native';

import { isLateTap } from '@/ui/late-taps';

type GuardedProps = Omit<
  PressableProps,
  'children' | 'onPressIn' | 'onPressOut' | 'onLongPress'
> & {
  children?: ReactNode;
  // For a control that comes alone on a screen already in use, and moves nothing else that is
  // pressed: only it drops a tap meant for what was in its place.
  comesAlone?: boolean;
};

// Everything that is pressed in flust, but the tab bar. A tap meant for what was on the screen a
// moment ago never acts on what has just come in its place: a touch that begins too early presses
// nothing, however long it lasts, and does not look as if it did. It stays a touch of this control
// alone, so a scroll that begins with it goes on. A screen reader presses without a touch, and is
// never held back (docs/decisions/0048-router-per-root.md).
function GuardedPressable({
  accessibilityRole,
  onPress,
  style,
  comesAlone = false,
  ...props
}: GuardedProps) {
  // The press can come before what the touch changed is drawn, so the ref tells it.
  const late = useRef(false);
  const [looksLate, setLooksLate] = useState(false);
  const cameAt = useRef(-Infinity);
  useEffect(() => {
    if (comesAlone) cameAt.current = performance.now();
  }, [comesAlone]);

  function begin() {
    late.current = isLateTap() || isLateTap(cameAt.current);
    setLooksLate(late.current);
  }

  // The press comes right before the end of its touch, or right after, in the same task. Once both
  // are over, the next press may have no touch.
  function end() {
    queueMicrotask(() => {
      late.current = false;
    });
    setLooksLate(false);
  }

  function press(event: GestureResponderEvent) {
    if (!late.current) onPress?.(event);
  }

  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      onPressIn={begin}
      onPressOut={end}
      onPress={press}
      style={
        typeof style === 'function'
          ? ({ pressed }) => style({ pressed: pressed && !looksLate })
          : style
      }
    />
  );
}

export { GuardedPressable as Pressable };
