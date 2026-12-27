import { fireEvent, type screen } from '@testing-library/react-native';
import { View } from 'react-native';

type Host = ReturnType<typeof screen.getByText>;

const ROOM = 300;

// Stands in for the native views that say where a field is in the content of its scroll, here with
// 300 points of room, as over a keyboard. `scrollTo` and `scrollToEnd` get the moves.
export function fakePlaces(place: { y: number; height: number }) {
  const scrollTo = jest.fn();
  const scrollToEnd = jest.fn();
  const native = jest.requireMock<{ default: { prototype: object } }>(
    'react-native/Libraries/Components/ScrollView/ScrollView',
  );
  Object.assign(native.default.prototype, {
    scrollTo,
    scrollToEnd,
    getInnerViewRef: () => 'content',
  });
  Object.assign(View.prototype, {
    measureLayout: (_content: unknown, done: (...at: number[]) => void) =>
      done(0, place.y, 280, place.height),
  });
  return {
    scrollTo,
    scrollToEnd,
    shown: { y: place.y + place.height - ROOM, animated: expect.any(Boolean) },
  };
}

// Lays out the scroll around a field, then gives the field the focus with its cursor at `end`.
export async function writeIn(field: Host, end: number) {
  await fireEvent(scrollOf(field), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 280, height: ROOM } },
  });
  await fireEvent(field, 'focus', { nativeEvent: {} });
  await fireEvent(field, 'selectionChange', { nativeEvent: { selection: { start: end, end } } });
}

export function scrollOf(field: Host): Host {
  let host = field.parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  if (host === null) throw new Error('The field is not in a scroll.');
  return host;
}
