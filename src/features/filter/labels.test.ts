import { FILTER_INACTIVE_REASONS } from '@/domain/filter-state';
import { SCREEN_TIME_PROBLEMS, type ScreenTimeView } from '@/domain/screen-time';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import {
  confirmTitle,
  countdownParts,
  enableProblemText,
  filterStatusLine,
  filterValue,
  reasonAction,
  reasonActionLabel,
  reasonText,
  remainingLabel,
  requestFailureText,
  requestLine,
  shownFailure,
  spokenRequest,
} from '@/features/filter/labels';
import { createI18n } from '@/lib/i18n';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const english = createI18n('en').t;
const french = createI18n('fr').t;

describe('the filter labels', () => {
  it('name each state', () => {
    expect(filterValue(french, { state: 'on' })).toBe('Activé');
    expect(filterValue(english, { state: 'inactive', reason: 'vpn-off' })).toBe('Inactive');
    expect(filterStatusLine(french, { state: 'off' })).toBe('Le filtre est désactivé.');
    const unconfirmed = { state: 'unconfirmed', held: true } as const;
    expect(filterValue(french, unconfirmed)).toBe('À vérifier');
    expect(filterStatusLine(french, unconfirmed)).toBe(
      "flust n'arrive pas à vérifier que le filtre protège.",
    );
    const turnedOff = { state: 'unconfirmed-off' } as const;
    expect(filterValue(french, turnedOff)).toBe('À vérifier');
    expect(filterStatusLine(french, turnedOff)).toBe(
      "flust n'arrive pas à vérifier que le filtre est désactivé.",
    );
  });

  it('say why the iPhone request did not go through only when the state does not say it', () => {
    const shown = (screenTime: ScreenTimeView) =>
      shownFailure('unconfirmed', { available: true, screenTime });
    expect(shown({ state: 'on' })).toBe('failed.filter');
    expect(shown({ state: 'unknown' })).toBe('unconfirmed');
    expect(shown({ state: 'off' })).toBeNull();
    expect(shown({ state: 'unconfirmed-off' })).toBeNull();
    expect(requestFailureText(french, 'unconfirmed')).toBe(
      "flust n'arrive pas à vérifier que le filtre est désactivé.",
    );
    expect(requestFailureText(english, 'failed.filter')).toMatch(/It stays on/);
  });

  it('say why a change failed on Android only while its state agrees', () => {
    const on = {
      available: true,
      consent: true,
      running: true,
      enabled: true,
      youtubeStrict: true,
      stopReason: null,
      strictPrivateDns: false,
      otherVpn: false,
      silence: null,
      alwaysOn: null,
      lockdown: null,
      pausedIfUnused: null,
    } as const;
    for (const failure of ['failed.filter', 'failed.youtube'] as const) {
      expect(shownFailure(failure, on)).toBe(failure);
      expect(shownFailure(failure, { ...on, enabled: false, running: false })).toBeNull();
    }
    const inactive = { ...on, strictPrivateDns: true };
    expect(shownFailure('failed.filter', inactive)).toBe('notOff.filter');
    expect(shownFailure('failed.youtube', inactive)).toBe('notOff.youtube');
    expect(requestFailureText(french, 'notOff.filter')).toBe(
      "Le filtre n'a pas pu être désactivé.",
    );
    expect(requestFailureText(french, 'notOff.youtube')).toBe(
      "YouTube strict n'a pas pu être désactivé.",
    );
    expect(shownFailure('failed.youtube', { ...inactive, youtubeStrict: false })).toBeNull();
    expect(shownFailure('failed.filter', { ...on, youtubeStrict: false })).toBe('failed.filter');
    expect(shownFailure('failed.youtube', { ...on, youtubeStrict: false })).toBeNull();
    expect(shownFailure('youtubeOn', { ...on, youtubeStrict: false })).toBe('youtubeOn');
    expect(shownFailure('youtubeOn', on)).toBeNull();
    expect(shownFailure('youtubeOn', { ...on, enabled: false, youtubeStrict: false })).toBeNull();
    expect(requestFailureText(french, 'youtubeOn')).toBe("YouTube strict n'a pas pu être activé.");
    const unread = { ...on, enabled: null, youtubeStrict: null, running: false };
    expect(shownFailure('failed.filter', unread)).toBe('notOff.filter');
    expect(shownFailure('failed.youtube', unread)).toBe('notOff.youtube');
    expect(shownFailure('youtubeOn', unread)).toBe('youtubeOn');
    expect(shownFailure('saveFailed', { ...on, strictPrivateDns: true })).toBe('saveFailed');
  });

  it('show no value while the state is not known', () => {
    expect(filterValue(english, { state: 'checking' })).toBeUndefined();
    expect(filterValue(english, { state: 'unknown' })).toBeUndefined();
  });

  it.each(SCREEN_TIME_PROBLEMS)('say what to do after the problem %s', (problem) => {
    expect(enableProblemText(french, problem)).not.toContain('filter.');
    expect(enableProblemText(english, problem)).not.toBe(enableProblemText(english, 'failed'));
  });

  it.each(FILTER_INACTIVE_REASONS)('explain the reason %s and what to do', (reason) => {
    expect(reasonText(french, reason)).not.toContain('filter.');
    const action = reasonAction(reason);
    if (reason !== 'lists') expect(reasonActionLabel(english, reason)).not.toContain('filter.');
    expect(action === null).toBe(reason === 'lists');
  });

  it('send strict Private DNS to the network settings and the rest to turning it back on', () => {
    expect(reasonAction('private-dns')).toBe('network-settings');
    expect(reasonAction('other-vpn')).toBe('enable');
    expect(reasonAction('settings')).toBe('enable');
  });

  it('count whole minutes, rounded up', () => {
    expect(remainingLabel(french, 17 * MS_PER_MINUTE + 1)).toBe('18 min');
  });

  it('say what waits and for how long, then how long is left to confirm', () => {
    expect(
      requestLine(french, { kind: 'filter', phase: 'waiting', waitMs: 18 * MS_PER_MINUTE }),
    ).toBe('Tu pourras confirmer dans 18 min.');
    expect(requestLine(english, { kind: 'youtube', phase: 'waiting', waitMs: MS_PER_MINUTE })).toBe(
      'You can confirm in 1 min.',
    );
    expect(
      requestLine(english, { kind: 'filter', phase: 'confirm', confirmMs: 9 * MS_PER_MINUTE }),
    ).toBe("Confirm within 9 min, or you'll have to start again.");
    expect(requestLine(english, { kind: 'filter', phase: 'expired' })).toBeNull();
  });

  // Read again as it changes, and the last minute would otherwise be read each second.
  it('stay the same through the last minute', () => {
    for (const ms of [1, 30 * MS_PER_SECOND, MS_PER_MINUTE - 1]) {
      expect(requestLine(french, { kind: 'filter', phase: 'waiting', waitMs: ms })).toBe(
        "Tu pourras confirmer dans moins d'une minute.",
      );
      expect(requestLine(english, { kind: 'filter', phase: 'confirm', confirmMs: ms })).toBe(
        "Less than a minute left to confirm, or you'll have to start again.",
      );
    }
  });

  it('read a new request aloud with what it is about', () => {
    expect(
      spokenRequest(english, { kind: 'youtube', phase: 'waiting', waitMs: 20 * MS_PER_MINUTE }),
    ).toBe('You asked to turn Strict YouTube off. You can confirm in 20 min.');
  });

  it('count down to the second, rounded up, with no minutes in the last one', () => {
    expect(countdownParts(20 * MS_PER_MINUTE)).toEqual({ minutes: '20', seconds: '00' });
    expect(countdownParts(18 * MS_PER_MINUTE + 4001)).toEqual({ minutes: '18', seconds: '05' });
    expect(countdownParts(MS_PER_MINUTE)).toEqual({ minutes: '1', seconds: '00' });
    expect(countdownParts(MS_PER_MINUTE - 1000)).toEqual({ minutes: null, seconds: '59' });
    expect(countdownParts(1)).toEqual({ minutes: null, seconds: '1' });
  });

  it('ask about what the request turns off', () => {
    expect(confirmTitle(english, { kind: 'youtube', phase: 'confirm', confirmMs: 1 })).toBe(
      'Turn Strict YouTube off?',
    );
    expect(confirmTitle(french, { kind: 'filter', phase: 'confirm', confirmMs: 1 })).toBe(
      'Désactiver le filtre ?',
    );
  });
});
