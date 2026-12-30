import { requireOptionalNativeModule, type EventSubscription } from 'expo';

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
  setIconAction?(label: string): Promise<unknown>;
  clearIconAction?(): Promise<unknown>;
  takeIconTap?(): Promise<unknown>;
  addListener?(event: 'onIconTap', listener: () => void): EventSubscription;
};

export const flustPrivacy = requireOptionalNativeModule<FlustPrivacy>('FlustPrivacy');
