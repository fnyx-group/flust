import type { TFunction } from 'i18next';

// With ordinary spaces: the narrow one that French puts before a question mark on a screen makes a
// text message twice as long.
export function defaultMessage(t: TFunction): string {
  return t('trustedPerson.defaultMessage').replace(/\s/g, ' ');
}
