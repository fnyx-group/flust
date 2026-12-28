import { act, renderHook } from '@testing-library/react-native';
import { Keyboard, type ScrollViewInstance } from 'react-native';

import {
  CURSOR_SETTLES_MS,
  FollowContext,
  offsetShowing,
  useFollowedField,
  useFollowedScroll,
  useNestedField,
} from '@/ui/keyboard-screen';

describe('offsetShowing', () => {
  const field = { bottom: 1000, line: 60 };

  it('stays where it is while the last line is in view', () => {
    expect(offsetShowing(field, 900, 168)).toBe(900);
  });

  it('goes just far enough to show the last line whole, from above or from below', () => {
    expect(offsetShowing(field, 0, 168)).toBe(832);
    expect(offsetShowing(field, 990, 168)).toBe(940);
  });

  it('never goes over the top, and shows the bottom of a line higher than the room', () => {
    expect(offsetShowing({ bottom: 100, line: 60 }, 0, 168)).toBe(0);
    expect(offsetShowing(field, 0, 40)).toBe(960);
  });
});

// A title over a text, as on the note screen, with what the platforms send.
describe('the end of the field that has the focus', () => {
  const layout = (y: number, height: number) =>
    ({ nativeEvent: { layout: { x: 0, y, width: 280, height } } }) as never;
  const cursor = (end: number) => ({ nativeEvent: { selection: { start: end, end } } }) as never;
  const scrolled = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } }) as never;
  const settle = () => act(async () => jest.advanceTimersByTime(CURSOR_SETTLES_MS));

  let keyboardShown: () => void;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      if (event === 'keyboardDidShow') keyboardShown = listener as () => void;
      return { remove: () => undefined };
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  // Scrolls as the platform does, which can stop short of what it is asked.
  async function note(title: string, body: string, { reduceMotion = false, limit = 9_999 } = {}) {
    const { result, rerender } = await renderHook(
      (texts: { title: string; body: string }) => {
        const follow = useFollowedScroll(reduceMotion);
        const titleField = useFollowedField(follow, texts.title, 50);
        const bodyField = useFollowedField(follow, texts.body, 60);
        return { scroll: follow.scroll, title: titleField.handlers, body: bodyField };
      },
      { initialProps: { title, body } },
    );
    const scrollTo = jest.fn(({ y }: { y: number }) =>
      result.current.scroll.onScroll(scrolled(Math.min(y, limit))),
    );
    result.current.scroll.ref.current = { scrollTo } as unknown as ScrollViewInstance;
    result.current.scroll.onLayout(layout(0, 428));
    result.current.title.onLayout(layout(100, 250));
    result.current.body.handlers.onLayout(layout(360, 900));
    const { scroll, title: titleField } = result.current;
    return {
      scroll,
      title: titleField,
      body: result.current.body.handlers,
      result,
      rerender,
      scrollTo,
    };
  }

  it('comes above the keyboard for the text, not what is under the text', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text');
    body.onFocus();
    body.onSelectionChange(cursor(4));
    await settle();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1260 - 428, animated: true });
    scroll.onLayout(layout(0, 168));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1260 - 168, animated: true });
  });

  it('comes above the keyboard for the title, and stays there as it grows', async () => {
    const { scroll, title, rerender, scrollTo } = await note('Title', 'Text');
    title.onFocus();
    title.onSelectionChange(cursor(5));
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
    scroll.onLayout(layout(0, 168));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 350 - 168, animated: true });
    title.onSelectionChange(cursor(6));
    await rerender({ title: 'Title.', body: 'Text' });
    title.onLayout(layout(100, 300));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 400 - 168, animated: false });
  });

  it('is found again when the return key goes from the title to an empty text', async () => {
    const { scroll, title, body, scrollTo } = await note('Title', '');
    scroll.onLayout(layout(0, 168));
    title.onFocus();
    title.onBlur();
    body.onLayout(layout(360, 60));
    body.onFocus();
    await settle();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 420 - 168, animated: true });
  });

  it('waits for the place of a tap, even when the keyboard comes first', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text');
    body.onFocus();
    body.onSelectionChange(cursor(4));
    await settle();
    body.onBlur();
    scroll.onScroll(scrolled(0));
    scrollTo.mockClear();
    body.onFocus();
    scroll.onLayout(layout(0, 168));
    keyboardShown();
    body.onSelectionChange(cursor(1));
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('is shown when the app sends the cursor there, with no word from the platform', async () => {
    const { scroll, body, result, rerender, scrollTo } = await note('Title', 'Text');
    scroll.onLayout(layout(0, 168));
    body.onFocus();
    body.onSelectionChange(cursor(1));
    await settle();
    expect(scrollTo).not.toHaveBeenCalled();
    await rerender({ title: 'Title', body: 'Text and a starter' });
    result.current.body.sentToEnd();
    body.onLayout(layout(360, 960));
    await settle();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1320 - 168, animated: true });
  });

  it('leaves the user where they scrolled, until they write', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text', { reduceMotion: true });
    body.onFocus();
    body.onSelectionChange(cursor(4));
    await settle();
    scroll.onLayout(layout(0, 168));
    scroll.onScroll(scrolled(1300));
    scrollTo.mockClear();
    // Back closes the keyboard of Android and the field keeps the focus.
    scroll.onLayout(layout(0, 428));
    expect(scrollTo).not.toHaveBeenCalled();
    body.onSelectionChange(cursor(5));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 1200, animated: false });
  });

  it('is asked for again after a scroll that the platform stopped short', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text', { limit: 700 });
    scroll.onLayout(layout(0, 168));
    body.onFocus();
    body.onSelectionChange(cursor(4));
    await settle();
    scrollTo.mockClear();
    body.onSelectionChange(cursor(5));
    expect(scrollTo).toHaveBeenCalledWith({ y: 1260 - 168, animated: false });
  });

  it('is shown once the keyboard is there', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text');
    body.onFocus();
    body.onSelectionChange(cursor(4));
    await settle();
    scroll.onScroll(scrolled(0));
    scrollTo.mockClear();
    keyboardShown();
    expect(scrollTo).toHaveBeenCalledWith({ y: 1260 - 428, animated: true });
  });

  it('is left alone while the cursor is elsewhere, or once the focus is gone', async () => {
    const { scroll, body, scrollTo } = await note('Title', 'Text');
    body.onFocus();
    body.onSelectionChange(cursor(1));
    await settle();
    scroll.onLayout(layout(0, 168));
    body.onBlur();
    body.onSelectionChange(cursor(4));
    keyboardShown();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});

// A failure at the end of the content, under fields that would come back into view with the keyboard.
describe('a message held in view', () => {
  const cursor = { nativeEvent: { selection: { start: 4, end: 4 } } } as never;

  async function heldOver() {
    let keyboardShown: () => void = () => undefined;
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      if (event === 'keyboardDidShow') keyboardShown = listener as () => void;
      return { remove: () => undefined };
    });
    const { result, rerender } = await renderHook(
      ({ text }: { text: string }) => {
        const follow = useFollowedScroll(true);
        return {
          follow,
          first: useFollowedField(follow, text, 60).handlers,
          second: useFollowedField(follow, 'Text', 60).handlers,
        };
      },
      { initialProps: { text: 'Text' } },
    );
    const { follow, first, second } = result.current;
    const scrollTo = jest.fn();
    const scrollToEnd = jest.fn();
    follow.scroll.ref.current = { scrollTo, scrollToEnd } as unknown as ScrollViewInstance;
    follow.scroll.onLayout({ nativeEvent: { layout: { height: 168 } } } as never);
    first.onLayout({ nativeEvent: { layout: { y: 0, height: 900 } } } as never);
    first.onFocus();
    first.onSelectionChange(cursor);
    follow.holdEnd(true);
    const comesBack = () => {
      scrollToEnd.mockClear();
      keyboardShown();
      return scrollToEnd.mock.calls.length > 0;
    };
    return { follow, first, second, rerender, comesBack, scrollTo, scrollToEnd };
  }
  afterEach(() => jest.restoreAllMocks());

  it('stays as the room and the content change, and as the same field gets the focus back', async () => {
    const { follow, first, comesBack, scrollTo, scrollToEnd } = await heldOver();
    expect(scrollToEnd).toHaveBeenCalledTimes(1);
    follow.scroll.onContentSizeChange();
    expect(scrollToEnd).toHaveBeenCalledTimes(2);
    follow.scroll.onLayout({ nativeEvent: { layout: { height: 100 } } } as never);
    expect(scrollToEnd).toHaveBeenCalledTimes(3);
    first.onBlur();
    first.onFocus();
    expect(comesBack()).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each<[string, (on: Awaited<ReturnType<typeof heldOver>>) => unknown]>([
    ['writes', ({ rerender }) => rerender({ text: 'Text.' })],
    ['touches the field', ({ first }) => first.onPressIn()],
    ['goes to another field', ({ second }) => second.onFocus()],
    ['scrolls', ({ follow }) => follow.scroll.onScrollBeginDrag()],
    ['is told something else', ({ follow }) => follow.holdEnd(false)],
  ])('is let go once the person %s', async (_, act) => {
    const on = await heldOver();
    expect(on.comesBack()).toBe(true);
    await act(on);
    expect(on.comesBack()).toBe(false);
  });
});

// Its start moves up in the text while its end stays at the end of it.
it('does not follow a selection made backwards from the end', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(() => {
    const follow = useFollowedScroll(true);
    return { follow, field: useFollowedField(follow, 'A long walk', 60) };
  });
  const { follow, field } = result.current;
  const select = (start: number, end: number) =>
    field.handlers.onSelectionChange({ nativeEvent: { selection: { start, end } } } as never);
  const scrollTo = jest.fn();
  follow.scroll.ref.current = { scrollTo } as unknown as ScrollViewInstance;
  follow.scroll.onLayout({ nativeEvent: { layout: { height: 168 } } } as never);
  field.handlers.onLayout({ nativeEvent: { layout: { y: 0, height: 900 } } } as never);
  field.handlers.onFocus();
  select(11, 11);
  await act(async () => jest.advanceTimersByTime(CURSOR_SETTLES_MS));
  expect(scrollTo).toHaveBeenCalledTimes(1);

  follow.scroll.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 100 } } } as never);
  select(4, 11);
  select(2, 11);
  expect(scrollTo).toHaveBeenCalledTimes(1);
  select(11, 11);
  expect(scrollTo).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
});

// A field in the last card of a list, whose place in the content is measured.
describe('a field deeper in the content', () => {
  let scroll: ReturnType<typeof useFollowedScroll>['scroll'];

  it('has its last line above the keyboard while its text grows', async () => {
    jest.useFakeTimers();
    jest.spyOn(Keyboard, 'addListener').mockReturnValue({ remove: () => undefined });
    const place = { y: 700, height: 59 };
    const { result } = await renderHook(() => useNestedField('A walk', 16, 12), {
      wrapper: function Followed({ children }) {
        const follow = useFollowedScroll(true);
        scroll = follow.scroll;
        return <FollowContext value={follow}>{children}</FollowContext>;
      },
    });
    const scrollTo = jest.fn();
    scroll.ref.current = { scrollTo, getInnerViewRef: () => 'content' } as never;
    result.current.box.ref.current = {
      measureLayout: (_content: unknown, done: (...at: number[]) => void) =>
        done(0, place.y, 280, place.height),
    } as never;
    scroll.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 300 } } } as never);

    result.current.handlers.onFocus();
    result.current.handlers.onSelectionChange({
      nativeEvent: { selection: { start: 6, end: 6 } },
    } as never);
    await act(async () => jest.advanceTimersByTime(CURSOR_SETTLES_MS));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 759 - 300, animated: false });

    place.height = 90;
    result.current.box.onLayout();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 790 - 300, animated: false });

    // A passphrase shown under the field before pushes this one down, with no layout of its own.
    place.y = 760;
    scroll.onContentSizeChange();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 850 - 300, animated: false });
    // Content that changes under the field moves nothing.
    scrollTo.mockClear();
    scroll.onContentSizeChange();
    expect(scrollTo).not.toHaveBeenCalled();
    jest.restoreAllMocks();
    jest.useRealTimers();
  });
});
