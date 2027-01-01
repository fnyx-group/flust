import { act, type screen } from '@testing-library/react-native';

type Element = ReturnType<typeof screen.getByRole>;
type Handler = (event: object) => void;

const handlerOf = (element: Element, name: string) => element.props[name] as Handler;

// A tap that reaches what the screen shows now, whenever it is called.
export function tapOn(element: Element): () => void {
  const press = handlerOf(element, 'onClick');
  return () => press({ nativeEvent: {} });
}

// Taps that all come before the first one is drawn: each one reaches what the screen showed then.
export async function pressAtOnce(...elements: readonly Element[]) {
  const taps = elements.map(tapOn);
  await act(async () => taps.forEach((tap) => tap()));
}

// The same for a screen reader that moves adjustable elements up by one.
export async function incrementAtOnce(...elements: readonly Element[]) {
  const moves = elements.map((element) => handlerOf(element, 'onAccessibilityAction'));
  await act(async () =>
    moves.forEach((move) => move({ nativeEvent: { actionName: 'increment' } })),
  );
}
