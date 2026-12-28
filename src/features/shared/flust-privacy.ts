import { requireOptionalNativeModule } from 'expo';

// modules/flust-privacy. setSecure, bootCount and setDarkSystemBars exist on Android only,
// passcodeNotSet and closeShareSheet on iOS only. Null
// where the module is missing, such as on the web.
type FlustPrivacy = {
  elapsedMs(): number;
  bootCount?(): number;
  setSecure?(on: boolean): Promise<void>;
  setDarkSystemBars?(dark: boolean): Promise<void>;
  passcodeNotSet?(): Promise<unknown>;
  closeShareSheet?(): Promise<void>;
  identity?(): Promise<unknown>;
  setIdentity?(identity: string): Promise<unknown>;
};

export const flustPrivacy = requireOptionalNativeModule<FlustPrivacy>('FlustPrivacy');
