import { largeTextScale } from '@/ui/theme';

// How many ranks share a line. test/collection-fit.test.ts checks that no name breaks in its cell.
export function collectionColumns(fontScale: number): number {
  return fontScale > largeTextScale ? 2 : 3;
}
