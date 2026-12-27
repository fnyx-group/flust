import { plainText } from '@/ui/accent';

// The width a character takes at most, in shares of the size of the title, letter spacing
// included. An estimate on the safe side, checked against the bundled fonts in test/title-fit.test.ts.
const NARROW = 0.31;
const MEDIUM = 0.46;
const REGULAR = 0.57;
const CAPITAL = 0.69;
const WIDE = 0.9;

function characterWidth(character: string): number {
  if (/[\s.,!'\u2019\u00eeiljtfI]/.test(character)) return NARROW;
  if (/[rs?-]/.test(character)) return MEDIUM;
  if (/[mwMW]/.test(character)) return WIDE;
  if (/\p{Lu}/u.test(character)) return CAPITAL;
  return REGULAR;
}

// Lines break at spaces, but not at the no-break spaces before ? and !, nor after the hyphens, which
// a title draws as no-break ones.
export function wordsOf(title: string): string[] {
  return plainText(title).split(' ');
}

export function wordWidth(word: string): number {
  return [...word].reduce((width, character) => width + characterWidth(character), 0);
}

// The italic part is measured more closely: whether it fits on one line depends on it. The widths of
// its letters, letter spacing included, rounded up from the bundled font. Any other character gets
// the width of a wide one.
const ACCENT_WIDTHS: readonly (readonly [RegExp, number])[] = [
  [/[\s\u2019]/, 0.17],
  [/[.,'lI]/, 0.26],
  [/[fijt!]/, 0.3],
  [/[ces?]/, 0.38],
  [/r/, 0.4],
  [/[bgoqvyz-]/, 0.47],
  [/[adhkpx]/, 0.52],
  [/[nuV]/, 0.57],
];
const ACCENT_WIDE = 0.87;

// An accent does not change the width of a letter.
function accentCharacterWidth(character: string): number {
  const letter = character.normalize('NFD').charAt(0);
  return ACCENT_WIDTHS.find(([letters]) => letters.test(letter))?.[1] ?? ACCENT_WIDE;
}

export function accentWidth(accent: string): number {
  return [...accent].reduce((width, character) => width + accentCharacterWidth(character), 0);
}

type TitleFit = {
  readonly title: string;
  readonly fontSize: number;
  // The width of a line, in points.
  readonly room: number;
  readonly fontScale: number;
  readonly cap: number;
};

// How much a title grows with the system text size. Titles are the largest texts, and both
// platforms break a word that is wider than its line anywhere in it: a title stops growing where
// its longest word fills the line, and on a very narrow screen it gets smaller than its own size.
export function titleScale({ title, fontSize, room, fontScale, cap }: TitleFit): number {
  const longest = Math.max(...wordsOf(title).map(wordWidth));
  return Math.min(fontScale, cap, room / (longest * fontSize));
}

// Whether the italic part of a title stays on one line, so that a short one is never split: "Laisse
// passer" then "la vague.", rather than "la" at the end of the first line. One that is wider than
// the line wraps like the rest. The little that is kept free is for rounding: joined words that
// overflow would be broken between two letters.
export function keepsAccentWhole(accent: string, fontSize: number, room: number): boolean {
  return accentWidth(accent) * fontSize <= 0.98 * room;
}
