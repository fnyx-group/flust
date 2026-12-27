import { themeOf, themePreferences, toThemePreference } from './theme-preference';

describe('toThemePreference', () => {
  it.each(themePreferences)('reads %s back as stored', (preference) => {
    expect(toThemePreference(preference)).toBe(preference);
  });

  it.each([null, '', 'Dark', 'sepia', '1'])('reads %p as the dark theme, the default', (stored) => {
    expect(toThemePreference(stored)).toBe('dark');
  });
});

describe('themeOf', () => {
  it.each(['light', 'dark'] as const)(
    'follows a %s phone, and dark when it does not say',
    (phone) => {
      expect(themeOf('phone', phone)).toBe(phone);
      expect(themeOf('phone', null)).toBe('dark');
      expect(themeOf('phone', undefined)).toBe('dark');
    },
  );

  it('keeps the chosen theme whatever the phone does', () => {
    expect(themeOf('light', 'dark')).toBe('light');
    expect(themeOf('dark', 'light')).toBe('dark');
    expect(themeOf('light', null)).toBe('light');
  });
});
