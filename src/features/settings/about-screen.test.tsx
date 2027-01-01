import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { I18nextProvider } from 'react-i18next';
import { Linking } from 'react-native';

import { AboutScreen } from '@/features/settings/about-screen';
import { createI18n } from '@/lib/i18n';
import type { Language } from '@/lib/i18n/language';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue();
beforeEach(() => openURL.mockClear());

async function open(language: Language) {
  const i18n = createI18n(language);
  await renderRouter(
    { index: () => null, about: AboutScreen },
    {
      initialUrl: '/about',
      wrapper: ({ children }) => <I18nextProvider i18n={i18n}>{children}</I18nextProvider>,
    },
  );
}

// The label says it when the policy opens in another language, to the eye and to a screen reader.
it.each([
  ['fr', 'Politique de confidentialité', 'https://fnyx-group.org/confidentialite/'],
  ['en', 'Privacy policy', 'https://fnyx-group.org/en/privacy/'],
  ['es', 'Política de privacidad en inglés', 'https://fnyx-group.org/en/privacy/'],
  ['de', 'Datenschutzerklärung auf Englisch', 'https://fnyx-group.org/en/privacy/'],
] as const)('opens the privacy policy in a language of the site, from %s', async (...row) => {
  const [language, name, url] = row;
  await open(language);
  expect(screen.getByText(name)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('link', { name }));
  expect(openURL.mock.calls).toEqual([[url]]);
});
