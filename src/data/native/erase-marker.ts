import { requireNativeModule } from 'expo';

import type { EraseMarker } from '@/data/erase-marker';

// modules/flust-video, on Android and iOS. It holds nothing else.
type FlustVideo = {
  writeEraseMarker(): Promise<void>;
  eraseMarkerExists(): Promise<boolean>;
  removeEraseMarker(): Promise<void>;
};

function native(): FlustVideo {
  return requireNativeModule<FlustVideo>('FlustVideo');
}

export const eraseMarker: EraseMarker = {
  write: async () => native().writeEraseMarker(),
  exists: async () => native().eraseMarkerExists(),
  remove: async () => native().removeEraseMarker(),
};
