import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createI18n } from '@/lib/i18n';
import { supportedLanguages } from '@/lib/i18n/language';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

// The Play Console declaration quotes the disclosure, and Google reviews the two side by side.
const declaration = readFileSync(
  join(__dirname, '../../../docs/release/google-play-vpn-declaration.md'),
  'utf8',
);

describe('the filter disclosure', () => {
  it.each(supportedLanguages)('reads in %s word for word as in the declaration', (language) => {
    const name = { en: 'English', fr: 'French', es: 'Spanish', de: 'German' }[language];
    const text = createI18n(language).t('filter.disclosure.text');
    expect(declaration).toContain(`${name}: "${text}"`);
  });
});
