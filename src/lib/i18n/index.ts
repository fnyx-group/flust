import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { fallbackLanguage, getDeviceLanguage, supportedLanguages, type Language } from './language';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';
import { ensurePluralRules } from './plural-rules';

const resources = {
  en: { translation: en },
  fr: { translation: fr },
  es: { translation: es },
  de: { translation: de },
} as const;

export function createI18n(language: Language) {
  ensurePluralRules();
  const instance = createInstance();
  // With initAsync off, init is done when it returns: the promise it also returns adds nothing.
  void instance.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: fallbackLanguage,
    supportedLngs: supportedLanguages,
    initAsync: false,
    interpolation: { escapeValue: false },
  });
  return instance;
}

export const i18n = createI18n(getDeviceLanguage());
