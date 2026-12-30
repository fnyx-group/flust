// The five senses, each with how many things to notice, from the easiest to find.
export const SENSES = [
  { id: 'see', count: 5 },
  { id: 'touch', count: 4 },
  { id: 'hear', count: 3 },
  { id: 'smell', count: 2 },
  { id: 'taste', count: 1 },
] as const;

export type Sense = (typeof SENSES)[number];
