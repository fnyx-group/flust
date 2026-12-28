import { act, userEvent, type screen } from '@testing-library/react-native';

// A tap with a finger: a touch that begins, lasts 130 ms and ends, under fake timers.
// `fireEvent.press` alone is the press of a screen reader, which has no touch.
export async function touch(control: ReturnType<typeof screen.getByRole>): Promise<void> {
  const finger = userEvent.setup({
    advanceTimers: (ms) => act(async () => jest.advanceTimersByTimeAsync(ms)),
  });
  await finger.press(control);
}
