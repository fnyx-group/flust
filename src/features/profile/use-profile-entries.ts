import { useCallback } from 'react';

import type { ProfileRepository } from '@/data/profile-repository';
import { useKeptRead } from '@/features/navigation/use-kept-read';

// The reasons, the plans and the risk moments, for their list and the editors opened from it.
export function useProfileEntries(profile: ProfileRepository) {
  return useKeptRead(useCallback(() => profile.loadEntries(), [profile]));
}
