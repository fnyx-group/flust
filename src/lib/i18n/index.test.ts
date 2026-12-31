import { createI18n } from './index';
import { supportedLanguages } from './language';
import de from './locales/de.json';
import en from './locales/en.json';
import es from './locales/es.json';
import fr from './locales/fr.json';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const LOCALES = { en, fr, es, de };

function keysOf(value: object, prefix = ''): string[] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === 'object' && child !== null
      ? keysOf(child, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

function valuesOf(value: object): string[] {
  return Object.values(value).flatMap((child) =>
    typeof child === 'object' && child !== null ? valuesOf(child) : [String(child)],
  );
}

function expectDayPlurals() {
  const french = createI18n('fr');
  expect(french.t('units.day', { count: 0 })).toBe('0 jour');
  expect(french.t('units.day', { count: 1 })).toBe('1 jour');
  expect(french.t('units.day', { count: 2 })).toBe('2 jours');

  const english = createI18n('en');
  expect(english.t('units.day', { count: 0 })).toBe('0 days');
  expect(english.t('units.day', { count: 1 })).toBe('1 day');
  expect(english.t('units.day', { count: 2 })).toBe('2 days');

  const spanish = createI18n('es');
  expect(spanish.t('units.day', { count: 0 })).toBe('0 días');
  expect(spanish.t('units.day', { count: 1 })).toBe('1 día');
  expect(spanish.t('units.day', { count: 2 })).toBe('2 días');

  const german = createI18n('de');
  expect(german.t('units.day', { count: 0 })).toBe('0 Tage');
  expect(german.t('units.day', { count: 1 })).toBe('1 Tag');
  expect(german.t('units.day', { count: 2 })).toBe('2 Tage');
}

describe('plurals', () => {
  it('follows the rules of each language', () => {
    expectDayPlurals();
  });

  describe('without Intl.PluralRules, as on Hermes', () => {
    const pluralRules = Intl.PluralRules;

    beforeEach(() => {
      Reflect.deleteProperty(Intl, 'PluralRules');
    });

    afterEach(() => {
      Object.assign(Intl, { PluralRules: pluralRules });
    });

    it('follows the rules of each language', () => {
      expectDayPlurals();
    });
  });
});

describe('locales', () => {
  it.each(supportedLanguages)('have exactly the same keys in %s as in English', (language) => {
    expect(keysOf(LOCALES[language]).sort()).toEqual(keysOf(en).sort());
  });

  // A variable that is missing, or misspelled, would show nothing or its own name.
  it.each(supportedLanguages)('take the same variables in %s as in French', (language) => {
    // A language can write "once" in the place of the count.
    const variables = (text: string) =>
      (text.match(/{{\w+}}/g) ?? []).filter((name) => name !== '{{count}}').sort();
    const of = (locale: object) => valuesOf(locale).map(variables);
    expect(of(LOCALES[language])).toEqual(of(fr));
  });

  // docs/design/design-system.md: the interface never says relapse.
  it.each([
    ['en', /relapse/i],
    ['fr', /rechute/i],
    ['es', /reca[ií]d/i],
    ['de', /rückf(a|ä)ll/i],
  ] as const)('never speak of a relapse in %s', (language, word) => {
    expect(valuesOf(LOCALES[language]).filter((text) => word.test(text))).toEqual([]);
  });

  // A question or an exclamation opens as it closes.
  it('open what they close in Spanish', () => {
    const count = (text: string, sign: string) => text.split(sign).length;
    const uneven = valuesOf(es).filter(
      (text) => count(text, '?') !== count(text, '¿') || count(text, '!') !== count(text, '¡'),
    );
    expect(uneven).toEqual([]);
  });

  // docs/design/design-system.md: a narrow no-break space before ? ! ; and a no-break space
  // before :, so the sign never wraps alone onto the next line.
  it('put the right no-break space before French double punctuation', () => {
    const french = valuesOf(fr);
    expect(french.filter((text) => /(?<!\u202f)[?!;]/.test(text))).toEqual([]);
    expect(french.filter((text) => /(?<!\u00a0):/.test(text))).toEqual([]);
    expect(french.some((text) => text.includes('\u202f?'))).toBe(true);
  });

  // docs/design/design-system.md: sentences are joined with commas and full stops, never with a
  // separator sign or a colon.
  it.each(supportedLanguages)('use no separator signs in %s', (language) => {
    expect(
      valuesOf(LOCALES[language]).filter((text) =>
        /[\u00b7\u00ab\u00bb\u201c\u201d\u201e\u2014\u2013:;]/.test(text),
      ),
    ).toEqual([]);
  });
});
