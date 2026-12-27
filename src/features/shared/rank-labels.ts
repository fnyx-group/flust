import type { TFunction } from 'i18next';

import { FIRST_SEAL_YEAR, type Rank } from '@/domain/ranks';
import { plainText } from '@/ui/accent';

export function rankName(t: TFunction, rank: Rank): string {
  return t(`ranks.names.${rank.id}`);
}

const NUMERALS: readonly (readonly [number, string])[] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

// Circles and yearly seals are written in Roman numerals. Screen readers get the Arabic number
// instead, since they read "II" letter by letter.
export function romanNumeral(value: number): string {
  let rest = Math.floor(value);
  let numeral = '';
  for (const [amount, letters] of NUMERALS) {
    while (rest >= amount) {
      numeral += letters;
      rest -= amount;
    }
  }
  return numeral;
}

export type RankTitle = {
  // "Âme libre, an II".
  readonly name: string;
  // The same, with the year marked for the italic accent of a title.
  readonly accented: string;
  // "Âme libre, an 2".
  readonly spoken: string;
  readonly sealed: boolean;
};

// The rank name, followed by its yearly seal once there is one (docs/product/ranks.md).
export function rankTitle(t: TFunction, rank: Rank, seal: number | null): RankTitle {
  const name = rankName(t, rank);
  if (seal === null || seal < FIRST_SEAL_YEAR)
    return { name, accented: name, spoken: name, sealed: false };
  const accented = t('ranks.seal.title', { name, year: romanNumeral(seal) });
  return {
    name: plainText(accented),
    accented,
    spoken: plainText(t('ranks.seal.title', { name, year: seal })),
    sealed: true,
  };
}

// "An III", or "an 3" for screen readers.
export function sealYearText(t: TFunction, year: number): { text: string; spoken: string } {
  return {
    text: t('ranks.seal.year', { year: romanNumeral(year) }),
    spoken: t('ranks.seal.year', { year }),
  };
}
