import { maxFontScale, typography } from '@/ui/theme';
import { titleScale, wordWidth } from '@/ui/title-fit';

// Past this number of lines, a title pushes the text of its note off the screen.
const LINES = 3;

// The share of a line that words fill: the next one rarely ends right at the edge.
const FILL = 0.88;

// The scale of the title field of a note, from the size of a screen title, for the title it opens
// with: the size must not change under the eyes of the person who writes. A long title gets smaller
// to stay on about three lines and to keep its words whole, but never smaller than the title of a
// sheet, nor than the text of the note.
export function noteTitleScale(title: string, room: number, fontScale: number): number {
  const { fontSize } = typography.screenTitle;
  const smallest = Math.max(typography.heading.fontSize, typography.prose.fontSize * fontScale);
  const whole = titleScale({ title, fontSize, room, fontScale, cap: maxFontScale.noteTitle });
  const onThreeLines = (LINES * FILL * room) / (wordWidth(title) * fontSize);
  return Math.max(smallest / fontSize, Math.min(whole, onThreeLines));
}
