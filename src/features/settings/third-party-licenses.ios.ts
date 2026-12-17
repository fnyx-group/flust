import notices from '@/features/settings/third-party-licenses.ios.json';
import { librariesOf } from '@/features/settings/third-party-library';

// The JavaScript packages in the iOS bundle and the pods linked into the app. Android has its own
// file, so that each app carries only the notices of what it ships.
export const THIRD_PARTY_LIBRARIES = librariesOf(notices);
