import fs from 'node:fs';

import { fonts } from '@/ui/theme';

// The bundled files behind the families of the theme, for the tests that measure text.
const FILES: Record<(typeof fonts)[keyof typeof fonts], string> = {
  InterTight_400Regular: 'inter-tight/400Regular/InterTight_400Regular.ttf',
  InterTight_500Medium: 'inter-tight/500Medium/InterTight_500Medium.ttf',
  InterTight_600SemiBold: 'inter-tight/600SemiBold/InterTight_600SemiBold.ttf',
  InterTight_700Bold: 'inter-tight/700Bold/InterTight_700Bold.ttf',
  InstrumentSerif_400Regular_Italic:
    'instrument-serif/400Regular_Italic/InstrumentSerif_400Regular_Italic.ttf',
  IBMPlexMono_500Medium: 'ibm-plex-mono/500Medium/IBMPlexMono_500Medium.ttf',
};

export type FontFamily = keyof typeof FILES;

// What a glyph draws beyond its place on the line, all in shares of the text size: above the
// baseline, below it, left of its start and right of its end. Negative when it stays inside.
export type Ink = {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
};

export type Font = {
  readonly ascent: number;
  readonly descent: number;
  readonly features: readonly string[];
  has(character: string): boolean;
  // The width of a text without kerning, in shares of its size. Kerning is left out: in these fonts
  // it mostly brings letters closer, so the real text is a little narrower.
  width(text: string, options?: { tabular?: boolean }): number;
  ink(character: string): Ink | null;
};

const cache = new Map<FontFamily, Font>();

export function fontOf(family: FontFamily): Font {
  const known = cache.get(family);
  if (known !== undefined) return known;
  const font = readFont(fs.readFileSync(require.resolve(`@expo-google-fonts/${FILES[family]}`)));
  cache.set(family, font);
  return font;
}

// The few tables of a TrueType file that these tests need:
// https://learn.microsoft.com/typography/opentype/spec/otff
function readFont(file: Buffer): Font {
  const table = (tag: string): Buffer => {
    for (let at = 12; at < 12 + 16 * file.readUInt16BE(4); at += 16) {
      if (file.toString('latin1', at, at + 4) !== tag) continue;
      const start = file.readUInt32BE(at + 8);
      return file.subarray(start, start + file.readUInt32BE(at + 12));
    }
    throw new Error(`No ${tag} table`);
  };
  const [head, hhea, hmtx, loca, glyf] = ['head', 'hhea', 'hmtx', 'loca', 'glyf'].map(table) as [
    Buffer,
    Buffer,
    Buffer,
    Buffer,
    Buffer,
  ];
  const unit = head.readUInt16BE(18);
  const lastAdvance = hhea.readUInt16BE(34) - 1;
  const glyphs = readCharacters(table('cmap'));
  const { features, tabular } = readSubstitutions(table('GSUB'));

  const glyphOf = (character: string): number => {
    const glyph = glyphs.get(character.codePointAt(0) ?? 0);
    if (glyph === undefined) throw new Error(`No glyph for ${JSON.stringify(character)}`);
    return glyph;
  };
  const advance = (glyph: number) => hmtx.readUInt16BE(4 * Math.min(glyph, lastAdvance)) / unit;
  const offset = (glyph: number) =>
    head.readInt16BE(50) === 0 ? 2 * loca.readUInt16BE(2 * glyph) : loca.readUInt32BE(4 * glyph);

  return {
    ascent: hhea.readInt16BE(4) / unit,
    descent: -hhea.readInt16BE(6) / unit,
    features,
    has: (character) => glyphs.has(character.codePointAt(0) ?? 0),
    width: (text, options) =>
      [...text].map(glyphOf).reduce((sum, glyph) => {
        return sum + advance(options?.tabular ? (tabular.get(glyph) ?? glyph) : glyph);
      }, 0),
    ink: (character) => {
      const glyph = glyphOf(character);
      const start = offset(glyph);
      if (start === offset(glyph + 1)) return null;
      const [left = 0, bottom = 0, right = 0, top = 0] = [2, 4, 6, 8].map(
        (at) => glyf.readInt16BE(start + at) / unit,
      );
      return { top, bottom: -bottom, left: -left, right: right - advance(glyph) };
    },
  };
}

// The glyph of each character of the Basic Multilingual Plane (cmap format 4).
function readCharacters(cmap: Buffer): Map<number, number> {
  const glyphs = new Map<number, number>();
  for (let at = 4; at < 4 + 8 * cmap.readUInt16BE(2); at += 8) {
    const table = cmap.subarray(cmap.readUInt32BE(at + 4));
    if (table.readUInt16BE(0) !== 4) continue;
    const size = table.readUInt16BE(6);
    for (let segment = 0; segment < size; segment += 2) {
      const end = table.readUInt16BE(14 + segment);
      const start = table.readUInt16BE(16 + size + segment);
      const delta = table.readUInt16BE(16 + 2 * size + segment);
      const rangeAt = 16 + 3 * size + segment;
      const range = table.readUInt16BE(rangeAt);
      for (let code = start; code <= end && code !== 0xffff; code += 1) {
        const found = range === 0 ? code : table.readUInt16BE(rangeAt + range + 2 * (code - start));
        const glyph = found === 0 ? 0 : (found + delta) & 0xffff;
        if (glyph !== 0) glyphs.set(code, glyph);
      }
    }
  }
  return glyphs;
}

// The names of the features, and the tabular figure of each figure: a single substitution (type 1).
function readSubstitutions(gsub: Buffer) {
  const featureList = gsub.subarray(gsub.readUInt16BE(6));
  const lookupList = gsub.subarray(gsub.readUInt16BE(8));
  const features: string[] = [];
  const tabular = new Map<number, number>();
  for (let index = 0; index < featureList.readUInt16BE(0); index += 1) {
    const tag = featureList.toString('latin1', 2 + 6 * index, 6 + 6 * index);
    if (!features.includes(tag)) features.push(tag);
    if (tag !== 'tnum') continue;
    const feature = featureList.subarray(featureList.readUInt16BE(6 + 6 * index));
    for (let entry = 0; entry < feature.readUInt16BE(2); entry += 1) {
      const lookupIndex = feature.readUInt16BE(4 + 2 * entry);
      const lookup = lookupList.subarray(lookupList.readUInt16BE(2 + 2 * lookupIndex));
      for (let part = 0; part < lookup.readUInt16BE(4); part += 1) {
        let subtable = lookup.subarray(lookup.readUInt16BE(6 + 2 * part));
        let type = lookup.readUInt16BE(0);
        if (type === 7) {
          type = subtable.readUInt16BE(2);
          subtable = subtable.subarray(subtable.readUInt32BE(4));
        }
        if (type !== 1) throw new Error('Tabular figures are not a single substitution');
        const covered = readCoverage(subtable.subarray(subtable.readUInt16BE(2)));
        const listed = subtable.readUInt16BE(0) === 2;
        covered.forEach((glyph, order) => {
          const to = listed
            ? subtable.readUInt16BE(6 + 2 * order)
            : (glyph + subtable.readUInt16BE(4)) & 0xffff;
          tabular.set(glyph, to);
        });
      }
    }
  }
  return { features, tabular };
}

function readCoverage(coverage: Buffer): number[] {
  const count = coverage.readUInt16BE(2);
  if (coverage.readUInt16BE(0) === 1) {
    return Array.from({ length: count }, (_, index) => coverage.readUInt16BE(4 + 2 * index));
  }
  return Array.from({ length: count }, (_, index) => {
    const start = coverage.readUInt16BE(4 + 6 * index);
    const end = coverage.readUInt16BE(6 + 6 * index);
    return Array.from({ length: end - start + 1 }, (__, step) => start + step);
  }).flat();
}
