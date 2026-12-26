// Colors that stay the same in every theme, because they belong to a picture and not to the
// interface.

// The mark of flust, the black symbol on its violet square.
export const markColors = {
  background: '#A38BFF',
  symbol: '#000000',
} as const;

// The discreet mode's notebook icon (assets/discreet), drawn on its own grey, never in the
// brand's colors.
export const notebookColors = {
  background: '#26282E',
  page: '#E9DFC9',
  spine: '#CFC2A6',
} as const;
