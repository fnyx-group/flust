import {
  FULL_RING,
  JOURNAL_LOOP,
  LOOP_BOX,
  LOOP_LINES,
  LOOP_SHRINK,
  LOOP_TURN,
  loopLine,
  loopPath,
  OPEN_RING,
  WELCOME_LOOP,
  type LoopLine,
} from '@/ui/loop';

const loops = [
  ['welcome', WELCOME_LOOP],
  ['journal', JOURNAL_LOOP],
  ['open ring', OPEN_RING],
  ['full ring', FULL_RING],
] as const;

// How far an ellipse goes from its center, across and down.
function extent({ radii: [long, short], turn }: LoopLine, turned = 0): [number, number] {
  const angle = ((turn + turned) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [Math.hypot(long * cos, short * sin), Math.hypot(long * sin, short * cos)];
}

// Values of the mock-ups, in tenths of their units: the second ellipse of each drawing.
it.each([
  ['welcome', WELCOME_LOOP, [537.9, 66.9]],
  ['journal', JOURNAL_LOOP, [452.8, 48.6]],
] as const)('follows the design of the %s one', (_, loop, center) => {
  const line = loopLine(loop, 1);
  expect(line.center[0]).toBeCloseTo(center[0], 0);
  expect(line.center[1]).toBeCloseTo(center[1], 0);
  expect(line.radii[0]).toBeCloseTo(759.7, 0);
  expect(line.radii[1]).toBeCloseTo(358, 0);
  expect(line.turn).toBeCloseTo(32.54, 1);
});

it.each(loops)('closes the %s one: the last ellipse falls on the first', (_, loop) => {
  const first = loopLine(loop, 0);
  const last = loopLine(loop, LOOP_LINES - 1);
  expect(last.turn - first.turn).toBe(180);
  first.center.forEach((value, axis) => expect(last.center[axis]).toBeCloseTo(value));
  first.radii.forEach((value, axis) => expect(last.radii[axis]).toBeCloseTo(value));
});

it.each(loops)('keeps the %s one inside its box', (_, loop) => {
  for (let line = 0; line < LOOP_LINES; line += 1) {
    const drawn = loopLine(loop, line);
    extent(drawn).forEach((far, axis) =>
      expect(Math.abs(drawn.center[axis] ?? NaN) + far).toBeLessThan(LOOP_BOX / 2),
    );
  }
});

it('keeps the welcome one inside its box as it moves', () => {
  for (let step = 0; step < 48; step += 1) {
    const phase = (2 * Math.PI * step) / 48;
    const turned = LOOP_TURN * Math.sin(phase);
    const scale = 1 - (LOOP_SHRINK * (1 - Math.cos(phase))) / 2;
    const [cos, sin] = [Math.cos((turned * Math.PI) / 180), Math.sin((turned * Math.PI) / 180)];
    for (let line = 0; line < LOOP_LINES; line += 1) {
      const drawn = loopLine(WELCOME_LOOP, line);
      const [x, y] = drawn.center;
      const center = [x * cos - y * sin, x * sin + y * cos];
      extent(drawn, turned).forEach((far, axis) =>
        expect((Math.abs(center[axis] ?? NaN) + far) * scale).toBeLessThan(LOOP_BOX / 2),
      );
    }
  }
});

// Android draws it once into an image: the path is read once, not on each frame.
it.each(loops)('writes the %s one as one short path of whole numbers', (_, loop) => {
  const path = loopPath(loop);
  expect(path.match(/M/g)).toHaveLength(LOOP_LINES);
  expect(path.match(/A/g)).toHaveLength(2 * LOOP_LINES);
  expect(path).not.toMatch(/NaN|Infinity|\./);
  expect(path.length).toBeLessThan(6_000);
});

// An icon of 32 points, in a drawing of 200.
it('leaves the center of the open ring to its icon', () => {
  const nearest = Math.min(
    ...Array.from({ length: LOOP_LINES }, (_, line) => {
      const { center, radii } = loopLine(OPEN_RING, line);
      return Math.min(...radii) - Math.hypot(...center);
    }),
  );
  expect((nearest / LOOP_BOX) * 200).toBeGreaterThan(32 * Math.SQRT1_2);
});
