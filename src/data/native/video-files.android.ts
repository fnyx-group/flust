import { requireNativeModule } from 'expo';

import type { VideoFiles } from '@/data/storage-deps';

// modules/flust-video.
type FlustVideo = {
  listFiles(): Promise<string[]>;
  deleteFile(name: string): Promise<void>;
};

// Looked up at each call: in a build without the module the call fails, and an erase reports it
// rather than leaving the videos behind.
function native(): FlustVideo {
  return requireNativeModule<FlustVideo>('FlustVideo');
}

export const videoFiles: VideoFiles | null = {
  list: async () => native().listFiles(),
  remove: async (name) => native().deleteFile(name),
};
