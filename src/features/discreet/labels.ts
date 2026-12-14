import type { TFunction } from 'i18next';

import type { Identity } from '@/features/discreet/identity';

// iOS changes the icon only: the name under it stays flust, so its texts say less.
type Platform = 'android' | 'ios';

export function platformOf(os: string): Platform {
  return os === 'ios' ? 'ios' : 'android';
}

export function identityValue(t: TFunction, identity: Identity): string {
  return t(identity === 'discreet' ? 'discreet.value.on' : 'discreet.value.off');
}

export function identityName(t: TFunction, identity: Identity): string {
  return t(`discreet.${identity}.name`);
}

export function identitySubtitle(t: TFunction, identity: Identity, platform: Platform): string {
  return t(`discreet.${identity}.${platform}`);
}

export function introText(t: TFunction, platform: Platform): string {
  return t(`discreet.intro.${platform}`);
}

export function changesText(t: TFunction, platform: Platform): string {
  return t(`discreet.changesText.${platform}`);
}

export function staysText(t: TFunction, platform: Platform): string {
  return t(`discreet.staysText.${platform}`);
}

// On Android, disabling the launcher entry the app was opened from closes it, and the launcher
// can take a moment to show the new one, sometimes only in its app list. iOS stays open.
export function closesText(t: TFunction, platform: Platform): string | null {
  return platform === 'android' ? t('discreet.closes') : null;
}
