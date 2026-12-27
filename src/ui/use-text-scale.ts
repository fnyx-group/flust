import { useWindowDimensions } from 'react-native';

// The system text size, up to a cap of maxFontScale when the place of the text asks for one.
export function useTextScale(cap = Infinity): number {
  return Math.min(useWindowDimensions().fontScale, cap);
}
