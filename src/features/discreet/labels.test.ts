import {
  changesText,
  closesText,
  identityName,
  identitySubtitle,
  identityValue,
  introText,
  platformOf,
  staysText,
} from '@/features/discreet/labels';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const t = createI18n('fr').t;

describe('discreet mode labels', () => {
  it('reads every platform but iOS as Android', () => {
    expect(platformOf('ios')).toBe('ios');
    expect(platformOf('android')).toBe('android');
    expect(platformOf('web')).toBe('android');
  });

  it('names the identities and the setting value', () => {
    expect(identityName(t, 'default')).toBe('flust');
    expect(identityName(t, 'discreet')).toBe('Carnet');
    expect(identityValue(t, 'discreet')).toBe('Activé');
    expect(identityValue(t, 'default')).toBe('Désactivé');
  });

  it('says on iOS that only the icon changes', () => {
    expect(introText(t, 'ios')).toBe("Change l'icône de flust sur l'écran d'accueil du téléphone.");
    expect(identitySubtitle(t, 'discreet', 'ios')).toBe('Icône neutre, le nom reste flust');
    expect(identitySubtitle(t, 'discreet', 'android')).toBe('Icône et nom neutres');
    expect(changesText(t, 'ios')).toBe("L'icône sur l'écran d'accueil.");
    expect(staysText(t, 'ios')).toContain("Le nom flust sous l'icône");
    expect(staysText(t, 'android')).toContain('Le nom flust en haut des notifications');
  });

  it('names the notebook in each language', () => {
    expect(identityName(createI18n('en').t, 'discreet')).toBe('Notebook');
  });

  it('warns that the app closes on Android only', () => {
    expect(closesText(t, 'android')).toMatch(/^flust se ferme pendant le changement\./);
    expect(closesText(t, 'ios')).toBeNull();
  });
});
