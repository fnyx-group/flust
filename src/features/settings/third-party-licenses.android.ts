import notices from '@/features/settings/third-party-licenses.android.json';
import { librariesOf } from '@/features/settings/third-party-library';

// The JavaScript packages in the bundle and the native code in the release APK. The iPhone has its
// own file, so that each app carries only the notices of what it ships.
export const THIRD_PARTY_LIBRARIES = librariesOf(notices);
