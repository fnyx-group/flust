import type { EraseMarker } from '@/data/erase-marker';

// Android has its own erase-marker.android.ts. Elsewhere there is no marker yet: an erase cut short
// is not finished by the next launch.
export const eraseMarker: EraseMarker = {
  write: async () => undefined,
  exists: async () => false,
  remove: async () => undefined,
};
