import { drawingSize } from '@/features/onboarding/drawing-size';

const WAVE = { most: 125, least: 48 };

it('has the size of the mock-ups on a screen as high, and on a higher one', () => {
  expect(drawingSize(WAVE, 844, false)).toBe(125);
  expect(drawingSize(WAVE, 932, false)).toBe(125);
});

it('gives up what a lower screen lacks, then goes away', () => {
  expect(drawingSize(WAVE, 780, false)).toBe(61);
  expect(drawingSize(WAVE, 760, false)).toBeNull();
  expect(drawingSize(WAVE, 640, false)).toBeNull();
});

it('leaves its room to large text', () => {
  expect(drawingSize(WAVE, 932, true)).toBeNull();
});
