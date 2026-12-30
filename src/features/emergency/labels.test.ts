import { RHYTHM_IDS, RHYTHMS } from '@/domain/breathing';
import {
  breathingLabel,
  countdownText,
  rhythmOptions,
  spokenCountdown,
  spokenRhythm,
} from '@/features/emergency/labels';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const fr = createI18n('fr').t;
const en = createI18n('en').t;
const NBSP = '\u00a0';

describe('countdownText', () => {
  it('shows whole minutes, rounded up', () => {
    expect(countdownText(fr, { minutes: 20, seconds: 0 })).toBe(`20${NBSP}min restantes`);
    expect(countdownText(fr, { minutes: 19, seconds: 42 })).toBe(`20${NBSP}min restantes`);
    expect(countdownText(en, { minutes: 9, seconds: 0 })).toBe('9 min left');
  });

  it('counts zero and one in the singular in French', () => {
    expect(countdownText(fr, { minutes: 1, seconds: 0 })).toBe(`1${NBSP}min restante`);
    expect(countdownText(fr, { minutes: 0, seconds: 0 })).toBe(`0${NBSP}min restante`);
  });

  it('never shows zero while time remains', () => {
    expect(countdownText(en, { minutes: 0, seconds: 1 })).toBe('1 min left');
    expect(countdownText(en, { minutes: 0, seconds: 0 })).toBe('0 min left');
  });
});

describe('spokenCountdown', () => {
  it('reads the same minutes as the chip, in words', () => {
    expect(spokenCountdown(fr, { minutes: 19, seconds: 42 })).toBe('Encore 20 minutes');
    expect(spokenCountdown(en, { minutes: 0, seconds: 30 })).toBe('1 minute left');
    expect(spokenCountdown(en, { minutes: 20, seconds: 0 })).toBe('20 minutes left');
  });
});

describe('breathingLabel', () => {
  it('names each phase', () => {
    expect(
      (['inhale', 'again', 'hold', 'exhale'] as const).map((phase) => breathingLabel(fr, phase)),
    ).toEqual(['Inspire', 'Encore', 'Retiens', 'Expire']);
  });
});

describe('the rhythms', () => {
  it.each([
    ['French', fr],
    ['English', en],
  ])('are read in %s with the phases and the seconds that the flower has', (_, t) => {
    for (const id of RHYTHM_IDS) {
      const phases = RHYTHMS[id].map(
        ({ phase, seconds }) => `${breathingLabel(t, phase).toLowerCase()} ${seconds} s`,
      );
      expect(spokenRhythm(t, id).toLowerCase().replaceAll(NBSP, ' ')).toBe(phases.join(', '));
    }
  });

  it('are listed with what they are, the default first', () => {
    expect(rhythmOptions(fr).map(({ label }) => label)).toEqual([
      'Longue expiration',
      'Régulière',
      'Carrée',
    ]);
    expect(rhythmOptions(fr)[0]?.detail).toBe(
      'Deux inspirations par le nez, puis une longue expiration par la bouche',
    );
  });
});
