import {
  authenticateAsync,
  AuthenticationType,
  cancelAuthenticate,
  getEnrolledLevelAsync,
  SecurityLevel,
  supportedAuthenticationTypesAsync,
} from 'expo-local-authentication';
import { Platform } from 'react-native';

import { outcomeOf, type AuthOutcome } from '@/features/lock/auth-outcome';
import { whenUnanswered } from '@/features/lock/unanswered';
import { flustPrivacy } from '@/features/shared/flust-privacy';

export type Biometric = 'face' | 'fingerprint' | 'iris';

// What the device can unlock with. The lock needs at least a passcode: with no screen lock,
// anyone holding the phone could pass it. 'unknown' is a read that failed: the lock stays on and
// offers the passcode, since only a confirmed 'none' may open the app without asking.
export type DeviceSecurity =
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown' }
  | { readonly kind: 'passcode' }
  | { readonly kind: 'biometric'; readonly biometric: Biometric };

const BIOMETRICS: readonly [AuthenticationType, Biometric][] = [
  [AuthenticationType.FACIAL_RECOGNITION, 'face'],
  [AuthenticationType.FINGERPRINT, 'fingerprint'],
  [AuthenticationType.IRIS, 'iris'],
];

export async function deviceSecurity(): Promise<DeviceSecurity> {
  try {
    const level = await getEnrolledLevelAsync();
    if (level === SecurityLevel.NONE) return { kind: (await noScreenLock()) ? 'none' : 'unknown' };
    if (level === SecurityLevel.SECRET) return { kind: 'passcode' };
    const types = await supportedAuthenticationTypesAsync();
    const biometric = BIOMETRICS.find(([type]) => types.includes(type))?.[1];
    return biometric === undefined ? { kind: 'passcode' } : { kind: 'biometric', biometric };
  } catch {
    return { kind: 'unknown' };
  }
}

// On iOS, the module gives 'none' whatever keeps the phone from asking, such as a passing error of the
// system. Only iOS saying that no passcode is set confirms it.
async function noScreenLock(): Promise<boolean> {
  return Platform.OS !== 'ios' || (await flustPrivacy?.passcodeNotSet?.()) === true;
}

export type AuthLabels = { readonly prompt: string; readonly cancel: string };

// A prompt left unanswered reads as interrupted, and its late answer is lost: no backup, export or
// setting goes on from a prompt already given up.
export function authenticate(labels: AuthLabels): Promise<AuthOutcome> {
  return new Promise((resolve) => {
    const stopWaiting = whenUnanswered(() => resolve('interrupted'));
    void authenticateHoweverLate(labels).then((outcome) => {
      stopWaiting();
      resolve(outcome);
    });
  });
}

// For the lock screen, which decides itself what a late answer may still do. Biometrics with the
// device passcode as fallback, which the system offers itself.
export async function authenticateHoweverLate(labels: AuthLabels): Promise<AuthOutcome> {
  // On Android, a prompt that never answered makes the module refuse every later one until flust
  // restarts. Each prompt follows a tap in flust, so none is in front that this could close. It is
  // not waited for, since it may not answer either: the module runs it first. iOS has no such call.
  if (Platform.OS === 'android') cancelAuthenticate().catch(() => undefined);
  try {
    const result = await authenticateAsync({
      promptMessage: labels.prompt,
      cancelLabel: labels.cancel,
      disableDeviceFallback: false,
      requireConfirmation: false,
    });
    return outcomeOf(result);
  } catch {
    return 'interrupted';
  }
}
