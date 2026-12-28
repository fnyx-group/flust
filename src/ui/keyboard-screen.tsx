import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from 'react';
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
  type ViewInstance,
  type ViewStyle,
} from 'react-native';

import type { useMoreBelow } from '@/ui/more-below';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing } from '@/ui/theme';
import { useTextScale } from '@/ui/use-text-scale';

type KeyboardScreenProps = {
  header: ReactNode;
  // The scrolling content.
  children: ReactNode;
  // What stays visible above the keyboard, under the content.
  footer?: ReactNode;
  // Sheets and other modals, outside the area the keyboard resizes.
  overlay?: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  // For a drawing that goes from one edge of the screen to the other: the scroll is as wide as the
  // screen, and its content keeps its place.
  wide?: boolean;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  // From useFollowedScroll, in place of scrollRef.
  follow?: FollowedScroll;
  // From useMoreBelow, for a footer that shows its sign.
  watch?: ReturnType<typeof useMoreBelow>['watch'];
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
  wide = false,
  scrollRef,
  follow,
  watch,
}: KeyboardScreenProps) {
  return (
    <Screen bottomInset>
      <KeyboardAvoidingView style={styles.fill} behavior="padding">
        {header}
        <ScrollView
          titled={!wide}
          ref={scrollRef}
          style={[styles.fill, wide && styles.wide]}
          contentContainerStyle={[contentContainerStyle, wide && styles.inset]}
          keyboardShouldPersistTaps="handled"
          {...follow?.scroll}
          {...bothOf(follow?.scroll, watch)}
        >
          {follow === undefined ? (
            children
          ) : (
            <FollowContext value={follow}>{children}</FollowContext>
          )}
        </ScrollView>
        {footer}
      </KeyboardAvoidingView>
      {overlay}
    </Screen>
  );
}

// A field of the scrolling content: where its text ends, the height of its last line, its cursor
// and the length of its text. `sentToEnd` is set while the app moves the cursor to the end.
// `measure` finds its place again, for a field that is not a direct child of the content.
type Field = {
  bottom: number;
  line: number;
  cursor: number;
  length: number;
  sentToEnd: boolean;
  measure?: () => void;
};

const NO_CURSOR = -1;

// What the two that listen to the scroll each need.
function bothOf(
  follow: FollowedScroll['scroll'] | undefined,
  watch: KeyboardScreenProps['watch'],
): Partial<NonNullable<KeyboardScreenProps['watch']>> {
  if (watch === undefined) return {};
  return {
    ...watch,
    onContentSizeChange: (width, height) => {
      follow?.onContentSizeChange();
      watch.onContentSizeChange(width, height);
    },
    onLayout: (event) => {
      follow?.onLayout(event);
      watch.onLayout(event);
    },
    onScroll: (event) => {
      follow?.onScroll(event);
      watch.onScroll(event);
    },
  };
}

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
  // Set while a message at the end of the content must be read, over any field.
  const held = useRef(false);
  const lastRef = useRef<Field | null>(null);

  const showEnd = useCallback(
    (animated: boolean) => {
      if (held.current) {
        ref.current?.scrollToEnd({ animated: false });
        return;
      }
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

  // Shows the end of the content, and keeps it in view as the keyboard comes back after a system
  // dialog, until the person writes, touches a field or scrolls.
  const holdEnd = useCallback(
    (hold: boolean) => {
      held.current = hold;
      if (hold) showEnd(false);
    },
    [showEnd],
  );
  const release = useCallback(() => {
    held.current = false;
  }, []);

  // The message to read may have made the content longer. Otherwise, what is over the focused field
  // may have grown, such as a passphrase shown under the field before it.
  const onContentSizeChange = useCallback(() => {
    if (held.current) showEnd(false);
    else focusedRef.current?.measure?.();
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
    scroll: {
      ref,
      onScroll,
      onLayout,
      onContentSizeChange,
      onScrollBeginDrag: release,
      scrollEventThrottle: 16,
    },
    focusedRef,
    lastRef,
    showEnd,
    settle,
    holdEnd,
    release,
  };
}

type FollowedScroll = ReturnType<typeof useFollowedScroll>;
type FieldFollow = Omit<FollowedScroll, 'scroll' | 'holdEnd'>;

// One field: a direct child of the scrolling content, only as high as its text. `handlers` are for
// the field. `sentToEnd` says that the app moves its cursor to the end of its text, which iOS does
// not tell.
export function useFollowedField(
  { focusedRef, lastRef, showEnd, settle, release }: FieldFollow,
  value: string,
  line: number,
  measure?: () => void,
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
    // Written by the person, and not only drawn again.
    if (field.current.length !== value.length) release();
    field.current.length = value.length;
  }, [value, release]);

  useEffect(() => {
    field.current.measure = measure;
  });

  // Where the field is in the content.
  function place({ y, height }: { y: number; height: number }) {
    const moved = field.current.bottom !== y + height || field.current.line !== line;
    field.current.bottom = y + height;
    field.current.line = line;
    // Content that changes under the field leaves the person where they scrolled.
    if (moved) showEnd(false);
  }

  const handlers = {
    onFocus: () => {
      // The same field gets the focus back by itself after a system dialog.
      if (lastRef.current !== field.current) release();
      lastRef.current = field.current;
      focusedRef.current = field.current;
      settle();
    },
    onPressIn: release,
    onBlur: () => {
      field.current.sentToEnd = false;
      if (focusedRef.current === field.current) focusedRef.current = null;
    },
    // It can arrive before the new text, so an end past the known length counts as the end.
    onSelectionChange: (event: TextInputSelectionChangeEvent) => {
      const { start, end } = event.nativeEvent.selection;
      // A selection has no cursor. Its end can be the end of the text while the person moves its
      // start, up in the text.
      field.current.cursor = start === end ? end : NO_CURSOR;
      showEnd(false);
    },
    onLayout: (event: LayoutChangeEvent) => place(event.nativeEvent.layout),
  };

  function sentToEnd() {
    field.current.sentToEnd = true;
    settle();
  }

  return { handlers, sentToEnd, place };
}

// The height of a line of Inter Tight, for its size, or a little more.
export const LINE_SHARE = 1.3;

export const FollowContext = createContext<FollowedScroll | null>(null);

// Outside a scroll that follows its fields, nothing moves.
const NOT_FOLLOWED: FieldFollow = {
  focusedRef: { current: null },
  lastRef: { current: null },
  release: () => undefined,
  showEnd: () => undefined,
  settle: () => undefined,
};

// The same for a field deeper in the content, such as the last card of a list. `box` is for the
// view that holds it, whose place in the content is measured: its layout only says where it is in
// its own parent. The size of the text and what is under it in the field give its last line.
export function useNestedField(value: string, fontSize: number, under: number) {
  const line = LINE_SHARE * fontSize * useTextScale() + under;
  const follow = use(FollowContext);
  const box = useRef<ViewInstance>(null);
  const { handlers, place } = useFollowedField(follow ?? NOT_FOLLOWED, value, line, measure);

  function measure() {
    const content = follow?.scroll.ref.current?.getInnerViewRef();
    if (content === undefined || content === null) return;
    box.current?.measureLayout(content, (_x, y, _width, height) => place({ y, height }));
  }

  return {
    box: { ref: box, onLayout: measure },
    handlers: {
      onBlur: handlers.onBlur,
      onPressIn: handlers.onPressIn,
      onSelectionChange: handlers.onSelectionChange,
      onFocus: () => {
        measure();
        handlers.onFocus();
      },
    },
  };
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  wide: {
    marginHorizontal: -spacing.screen,
  },
  inset: {
    paddingHorizontal: spacing.screen,
  },
});
