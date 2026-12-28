import { NOTE_TITLE_MAX_LENGTH } from '@/domain/journal';
import { noteTitleScale } from '@/features/journal/note-title';
import { typography } from '@/ui/theme';

const ROOM = 350;
const size = (title: string, room = ROOM, fontScale = 1) =>
  typography.screenTitle.fontSize * noteTitleScale(title, room, fontScale);

it('writes a short title as large as the title of a screen', () => {
  expect(size('Le samedi soir')).toBe(34);
  expect(size('')).toBe(34);
});

it('gets smaller with the system text size, and not larger, to leave room to write', () => {
  expect(size('Le samedi soir', ROOM, 0.85)).toBeCloseTo(34 * 0.85);
  expect(size('Le samedi soir', 280, 1.5)).toBe(34);
});

it('gets smaller for a long word rather than break it', () => {
  const longWord = size('Développementalistes', 280);
  expect(longWord).toBeLessThan(34);
  expect(longWord).toBeGreaterThan(typography.heading.fontSize);
});

it('gets smaller for a title of more than three lines', () => {
  const title = 'une longue marche au bord de la mer '.repeat(4).slice(0, NOTE_TITLE_MAX_LENGTH);
  expect(size(title)).toBe(typography.heading.fontSize);
  expect(size(title.slice(0, 60))).toBeLessThan(34);
  expect(size(title.slice(0, 60))).toBeGreaterThan(typography.heading.fontSize);
});

it('stays at least as large as the text of the note', () => {
  const longest = 'W'.repeat(NOTE_TITLE_MAX_LENGTH);
  for (const fontScale of [0.85, 1, 1.3, 2]) {
    const { heading, prose } = typography;
    const text = prose.fontSize * fontScale;
    expect(size(longest, 280, fontScale)).toBeCloseTo(Math.max(heading.fontSize, text));
  }
});
