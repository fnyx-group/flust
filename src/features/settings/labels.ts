import type { TFunction } from 'i18next';

import type { ThemePreference } from '@/features/appearance/theme-preference';
import { DEVICE_LANGUAGE, resolveLanguage, type LanguagePreference } from '@/lib/i18n/language';

export const WEBSITE_URL = 'https://fnyx-group.org/flust/';
export const SOURCE_URL = 'https://github.com/fnyx-group/flust';
export const ASSOCIATION_URL = 'https://fnyx-group.org/association/';
export const SUPPORT_URL = 'https://fnyx-group.org/support/';

// The policy is on the site in French and in English. The label of every other language says that it
// opens in English.
export function privacyUrl(language: string): string {
  return resolveLanguage(language) === 'fr'
    ? 'https://fnyx-group.org/confidentialite/'
    : 'https://fnyx-group.org/en/privacy/';
}

// Each language is named in itself, so someone who chose the wrong one can still find theirs.
export function languageLabel(t: TFunction, preference: LanguagePreference): string {
  return preference === DEVICE_LANGUAGE
    ? t('settings.deviceLanguage')
    : t(`languages.${preference}`);
}

export function themeLabel(t: TFunction, preference: ThemePreference): string {
  return t(`settings.themes.${preference}`);
}

export function planCountLabel(t: TFunction, count: number): string {
  return t('settings.planCount', { count });
}
