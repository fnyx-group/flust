import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  StyleSheet,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type StyleProp,
  type TextInputSelectionChangeEvent,
  type ViewStyle,
} from 'react-native';

import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';

type KeyboardScreenProps = {
  header: ReactNode;
  // The scrolling content.
  children: ReactNode;
  // What stays visible above the keyboard, under the content.
  footer?: ReactNode;
  // Sheets and other modals, outside the area the keyboard resizes.
  overlay?: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  // From useFollowedScroll, in place of scrollRef.
  followed?: FollowedScroll['scroll'];
};

// A full screen whose content scrolls between a fixed header and a footer that rises with the
// keyboard. Android draws edge to edge, so the window no longer shrinks under the keyboard and
// both platforms need the padding.
export function KeyboardScreen({
  header,
  children,
  footer,
  overlay,
  contentContainerStyle,
  scrollRef,
  followed,
}: KeyboardScreenProps) {
  return (
    <Screen bottomInset>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {header}
        <ScrollView
          titled
          ref={scrollRef}
          style={styles.fill}
          contentContainerStyle={contentContainerStyle}
          keyboardShouldPersistTaps="handled"
          {...followed}
        >
          {children}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
      {overlay}
    </Screen>
  );
}

// A field of the scrolling content: where its text ends, the height of its last line, its cursor
// and the length of its text. `sentToEnd` is set while the app moves the cursor to the end.
type Field = { bottom: number; line: number; cursor: number; length: number; sentToEnd: boolean };

// How long a field that takes the focus has to say where its cursor is. iOS tells the focus first,
// then the place of the tap: until then, the cursor known is the one of the last visit.
export const CURSOR_SETTLES_MS = 100;

// The offset nearest to the current one that shows the last line of a field whole. Where the room
// is lower than the line, the bottom of the line shows.
export function offsetShowing(
  { bottom, line }: Pick<Field, 'bottom' | 'line'>,
  offset: number,
  room: number,
): number {
  const lowest = Math.max(0, bottom - room);
  const highest = Math.max(lowest, bottom - line);
  return Math.min(Math.max(offset, lowest), highest);
}

// A multiline field that grows with its text, inside a KeyboardScreen, would let the cursor sink
// under the keyboard as the user writes at its end: neither platform scrolls the parent for it.
// While the cursor is at the end of the field that has the focus, its last line stays in view, as
// the field grows and when the keyboard or a message takes room from the scroll. What is under the
// field goes out of view, and the user can still scroll to it.
export function useFollowedScroll(reduceMotion: boolean) {
  const ref = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const room = useRef(0);
  const focusedRef = useRef<Field | null>(null);
  const settling = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showEnd = useCallback(
    (animated: boolean) => {
      const field = focusedRef.current;
      if (settling.current !== null || field === null || field.cursor < field.length) return;
      const y = offsetShowing(field, offset.current, room.current);
      // Only onScroll writes the offset: the platform can stop a scroll short.
      if (y !== offset.current) ref.current?.scrollTo({ y, animated: animated && !reduceMotion });
    },
    [reduceMotion],
  );

  // Waits for the cursor of the focused field, then shows its end if that is where the cursor is.
  const settle = useCallback(() => {
    if (settling.current !== null) clearTimeout(settling.current);
    settling.current = setTimeout(() => {
      settling.current = null;
      const field = focusedRef.current;
      if (field?.sentToEnd === true) {
        field.sentToEnd = false;
        field.cursor = field.length;
      }
      showEnd(true);
    }, CURSOR_SETTLES_MS);
  }, [showEnd]);

  useEffect(
    () => () => {
      if (settling.current !== null) clearTimeout(settling.current);
      settling.current = null;
    },
    [],
  );

  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => showEnd(true));
    return () => subscription.remove();
  }, [showEnd]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offset.current = event.nativeEvent.contentOffset.y;
  }, []);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height } = event.nativeEvent.layout;
      const smaller = height < room.current;
      room.current = height;
      if (smaller) showEnd(true);
    },
    [showEnd],
  );

  return {
    scroll: { ref, onScroll, onLayout, scrollEventThrottle: 16 },
    focusedRef,
    showEnd,
    settle,
  };
}

type FollowedScroll = ReturnType<typeof useFollowedScroll>;

// One field: a direct child of the scrolling content, only as high as its text. `handlers` are for
// the field. `sentToEnd` says that the app moves its cursor to the end of its text, which iOS does
// not tell.
export function useFollowedField(
  { focusedRef, showEnd, settle }: Omit<FollowedScroll, 'scroll'>,
  value: string,
  line: number,
) {
  // An empty field has its cursor at the end before it says so.
  const field = useRef<Field>({
    bottom: 0,
    line,
    cursor: 0,
    length: value.length,
    sentToEnd: false,
  });

  useEffect(() => {
    field.current.length = value.length;
  }, [value]);

  const handlers = {
    onFocus: () => {
      focusedRef.current = field.current;
      settle();
    },
    onBlur: () => {
      field.current.sentToEnd = false;
      if (focusedRef.current === field.current) focusedRef.current = null;
    },
    // It can arrive before the new text, so an end past the known length counts as the end.
    onSelectionChange: (event: TextInputSelectionChangeEvent) => {
      field.current.cursor = event.nativeEvent.selection.end;
      showEnd(false);
    },
    onLayout: (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      field.current.bottom = y + height;
      field.current.line = line;
      showEnd(false);
    },
  };

  function sentToEnd() {
    field.current.sentToEnd = true;
    settle();
  }

  return { handlers, sentToEnd };
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
