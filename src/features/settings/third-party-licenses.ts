import type { ThirdPartyLibrary } from '@/features/settings/third-party-library';

// Platforms flust does not release, such as the web build, have no notices. iOS and Android have
// their own third-party-licenses.ios.ts and third-party-licenses.android.ts.
export const THIRD_PARTY_LIBRARIES: readonly ThirdPartyLibrary[] = [];
