// The height of the mock-ups, whose drawings leave the texts and the buttons just enough room.
const BOARD_HEIGHT = 844;

type Drawing = {
  // On a screen as high as the mock-ups, in points.
  readonly most: number;
  // Lower, it is not drawn.
  readonly least: number;
};

// A step of the onboarding, or the lock screen, has its drawing where the rest leaves it room: a
// lower screen takes the difference from the drawing first, and large text takes all of it.
export function drawingSize(
  { most, least }: Drawing,
  windowHeight: number,
  largeText: boolean,
): number | null {
  if (largeText) return null;
  const size = Math.min(most, most + windowHeight - BOARD_HEIGHT);
  return size < least ? null : size;
}
