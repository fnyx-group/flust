// The width a character takes at most, in shares of the size of the title, letter spacing
// included. An estimate on the safe side, checked against the bundled fonts in test/title-fit.test.ts.
const NARROW = 0.33;
const MEDIUM = 0.51;
const REGULAR = 0.58;
const FIGURE = 0.63;
const CAPITAL = 0.73;
const WIDE = 0.98;

function characterWidth(character: string): number {
  if (/[\s.,!'\u2019\u00eeiljtfI]/.test(character)) return NARROW;
  if (/[rs?-]/.test(character)) return MEDIUM;
  if (/[mwMW\u0152\u0153\u00e6]/.test(character)) return WIDE;
  if (/\d/.test(character)) return FIGURE;
  if (/\p{Lu}/u.test(character)) return CAPITAL;
  return REGULAR;
}

// Lines break at spaces, but not at the no-break spaces before ? and !, nor after the hyphens, which
// a title draws as no-break ones.
export function wordsOf(title: string): string[] {
  return title.split(' ');
}

export function wordWidth(word: string): number {
  return [...word].reduce((width, character) => width + characterWidth(character), 0);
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
