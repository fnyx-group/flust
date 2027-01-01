import { getLocales } from 'expo-localization';
import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Dimensions, Linking, Platform } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { err, ok } from '@/domain/result';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { recordError } from '@/features/errors/report-error';
import { HelpScreen } from '@/features/help/help-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { useRouter } from '@/features/navigation/use-router';
import { StorageContext } from '@/features/storage/storage-context';
import { TrustedPersonScreen } from '@/features/trusted-person/trusted-person-screen';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The trusted person over the real database and navigation: added, changed, removed, and reached
// from the help.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/errors/report-error', () => ({
  recordError: jest.fn(async () => undefined),
}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageCode: 'fr', regionCode: 'FR' }]),
}));

const french = createI18n('fr');
const SAVE = 'Enregistrer';
const OFFER = 'Ajouter une personne de confiance';
const WRITE = /^Écrire à Léa/;
const LINE = /^Appeler le 3 1 1 4/;
const DEFAULT = "Salut, tu as un moment ? J'aimerais te parler.";
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
let storage: Storage;
let openURL: jest.SpyInstance;

const phoneOf = (regionCode: string) => {
  const [locale] = jest
    .requireActual<typeof import('expo-localization')>('expo-localization')
    .getLocales();
  jest.mocked(getLocales).mockReturnValue([{ ...locale, regionCode }]);
};

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(500);
  });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function press(name: string | RegExp) {
  await fireEvent.press(button(name));
  await pass();
}

async function type(label: string, text: string) {
  await fireEvent.changeText(screen.getByLabelText(label), text);
}

const stored = async () => {
  const person = unwrap(await storage.trustedPerson.load());
  if (person === 'unreadable') throw new Error('The person cannot be read.');
  return person;
};
const keep = async (message = '', name = 'Léa') =>
  unwrap(
    await storage.trustedPerson.save(
      unwrap(parseTrustedPerson({ name, number: '+33 6 39 98 01 23', message })),
    ),
  );

const phoneLock = { set: (_locked: boolean): void => undefined };

function Root() {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    phoneLock.set = setLocked;
  }, []);
  return (
    <I18nextProvider i18n={french}>
      <LockContext value={{ locked } as LockApi}>
        <StorageContext value={storage}>
          <Stack screenOptions={{ headerShown: false }} />
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
}

// The help, and a way from it to the person, who is otherwise changed from the settings.
const change = { open: (): void => undefined };
function Help() {
  const router = useRouter();
  useEffect(() => {
    change.open = () => void router.push('/trusted-person');
  });
  return <HelpScreen />;
}

async function open(initialUrl: '/help' | '/trusted-person') {
  await renderRouter(
    {
      _layout: { unstable_settings: { anchor: 'index' }, default: Root },
      index: () => null,
      help: Help,
      'trusted-person': TrustedPersonScreen,
    },
    { initialUrl },
  );
  await pass();
}

beforeEach(async () => {
  jest.useFakeTimers();
  phoneOf('FR');
  openURL = jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(async () => {
  await act(async () => french.changeLanguage('fr'));
  Dimensions.set(initial);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('in the settings', () => {
  it('keeps what the person typed, with the text of flust left as its own', async () => {
    await open('/trusted-person');
    expect(button(SAVE)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Retirer cette personne' })).toBeNull();
    expect(screen.getByLabelText('Ton message')).toHaveDisplayValue(DEFAULT);
    await type('Son prénom', 'Léa');
    expect(button(SAVE)).toBeDisabled();
    await type('Son numéro', '06.39.98.01.23');
    await press(SAVE);
    expect(screen).toHavePathname('/');
    expect(await stored()).toEqual({
      name: 'Léa',
      number: { written: '06.39.98.01.23', dialed: '0639980123' },
      message: null,
    });
  });

  it("keeps the person's own text, and goes back to the one of flust once it is emptied", async () => {
    await keep();
    await open('/trusted-person');
    expect(button(SAVE)).toBeDisabled();
    await type('Ton message', 'Tu peux parler ?');
    await press(SAVE);
    expect((await stored())?.message).toBe('Tu peux parler ?');
    await screen.unmount();
    await open('/trusted-person');
    expect(screen.getByLabelText('Ton message')).toHaveDisplayValue('Tu peux parler ?');
    await type('Ton message', '');
    await press(SAVE);
    expect((await stored())?.message).toBeNull();
  });

  it.each([
    ['3114', /^C'est un numéro d'aide/],
    ['Léa', /^Écris le numéro avec des chiffres/],
    ['+33 06 39 98 01 23', /^Après cet indicatif, retire le premier 0/],
    ['0639', /^Ce numéro est trop court/],
  ])('says what is wrong with %s, and leaves it as it is', async (number, message) => {
    await open('/trusted-person');
    await type('Son prénom', 'Léa');
    await type('Son numéro', number);
    await press(SAVE);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Son numéro')).toHaveDisplayValue(number);
    expect(await stored()).toBeNull();
  });

  it('removes the person after a question, and only then', async () => {
    await keep();
    await open('/trusted-person');
    await press('Retirer cette personne');
    expect(screen.getByText('Retirer Léa\u202f?')).toBeOnTheScreen();
    expect(await stored()).not.toBeNull();
    await press('Retirer');
    expect(screen).toHavePathname('/');
    expect(await stored()).toBeNull();
  });

  it('says so when the phone could not store or remove the person', async () => {
    await keep();
    await open('/trusted-person');
    jest.spyOn(storage.trustedPerson, 'save').mockResolvedValue(err('storage-failed'));
    jest.spyOn(storage.trustedPerson, 'remove').mockResolvedValue(err('storage-failed'));
    await type('Son prénom', 'Zoé');
    await press(SAVE);
    expect(screen.getByRole('alert')).toHaveTextContent("Ça n'a pas été enregistré. Réessaie.");
    await press('Retirer cette personne');
    await press('Retirer');
    expect(screen.getByRole('alert')).toHaveTextContent("Ça n'a pas été retiré. Réessaie.");
  });

  it('never shows an empty form over someone who could not be read', async () => {
    await keep();
    const load = jest
      .spyOn(storage.trustedPerson, 'load')
      .mockResolvedValueOnce(err('storage-failed'));
    await open('/trusted-person');
    expect(screen.queryByLabelText('Son prénom')).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
    await press('Réessayer');
    expect(screen.getByLabelText('Son prénom')).toHaveDisplayValue('Léa');
  });

  it('keeps the text of flust as its own when the language changes under the form', async () => {
    await open('/trusted-person');
    await type('Son prénom', 'Léa');
    await type('Son numéro', '06 39 98 01 23');
    await act(async () => french.changeLanguage('en'));
    expect(screen.getByLabelText('Your message')).toHaveDisplayValue(DEFAULT);
    await press('Save');
    expect(await stored()).toMatchObject({ name: 'Léa', message: null });
  });

  it('says that the person cannot be read, and removes them', async () => {
    jest.spyOn(storage.trustedPerson, 'load').mockResolvedValueOnce(ok('unreadable'));
    const remove = jest.spyOn(storage.trustedPerson, 'remove');
    await open('/trusted-person');
    expect(
      screen.getByText(/^flust n'arrive plus à lire ce qui était gardé ici/),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText('Son prénom')).toHaveDisplayValue('');
    await press('Retirer cette personne');
    expect(screen.getByText('Retirer cette personne\u202f?')).toBeOnTheScreen();
    expect(remove).not.toHaveBeenCalled();
    await press('Retirer');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname('/');
  });

  it('gives the system nothing to keep or to suggest', async () => {
    await open('/trusted-person');
    for (const label of ['Son prénom', 'Son numéro', 'Ton message']) {
      expect(screen.getByLabelText(label).props).toMatchObject({
        importantForAutofill: 'no',
        textContentType: 'none',
      });
    }
  });
});

describe('in the help', () => {
  const names = () =>
    screen.getAllByRole('button').map(({ props }) => String(props.accessibilityLabel));
  const placeOf = (name: RegExp) => names().findIndex((label) => name.test(label));

  it.each([
    ['ios', '&'],
    ['android', '?'],
  ] as const)('writes and calls in one tap each on %s', async (os, separator) => {
    jest.replaceProperty(Platform, 'OS', os);
    await keep();
    await open('/help');
    await press(WRITE);
    const body = encodeURIComponent(DEFAULT);
    expect(openURL.mock.calls).toEqual([[`sms:+33639980123${separator}body=${body}`]]);
    await press('Appeler Léa');
    expect(openURL).toHaveBeenLastCalledWith('tel:+33639980123');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("sends the person's own text to the messages app", async () => {
    await keep('Tu peux passer ?');
    await open('/help');
    await press(WRITE);
    expect(String(openURL.mock.lastCall)).toContain('body=Tu%20peux%20passer%20%3F');
  });

  it('comes after the line of the professionals, and before the emergency numbers', async () => {
    await keep();
    await open('/help');
    expect(placeOf(LINE)).toBeGreaterThanOrEqual(0);
    expect(placeOf(WRITE)).toBeGreaterThan(placeOf(LINE));
    expect(placeOf(/^Appeler le 1 5/)).toBeGreaterThan(placeOf(WRITE));
    expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
  });

  it('comes after the emergency numbers in a country without a line', async () => {
    phoneOf('PT');
    await keep();
    await open('/help');
    expect(placeOf(/^Appeler le 1 1 2/)).toBeGreaterThanOrEqual(0);
    expect(placeOf(WRITE)).toBeGreaterThan(placeOf(/^Appeler le 1 1 2/));
  });

  it('says what to do when nothing opens, and records nothing of it', async () => {
    openURL.mockRejectedValue(new Error('Could not open URL sms:+33639980123'));
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await keep();
    await open('/help');
    await press(WRITE);
    const written =
      "Les messages ne se sont pas ouverts. Tu peux l'appeler, ou lui écrire depuis une autre app, au +33 6 39 98 01 23.";
    expect(screen.getByRole('alert')).toHaveTextContent(written);
    expect(announce).toHaveBeenLastCalledWith(written, { queue: true });
    await press('Appeler Léa');
    expect(screen.getByRole('alert')).toHaveTextContent(
      "L'appel ne s'est pas lancé. Tu peux composer le +33 6 39 98 01 23 toi-même.",
    );
    expect(recordError).not.toHaveBeenCalled();
  });

  it('forgets the number of someone who has been replaced', async () => {
    openURL.mockRejectedValue(new Error('Nothing opened.'));
    await keep();
    await open('/help');
    await press(WRITE);
    expect(screen.getByRole('alert')).toHaveTextContent(/39 98 01 23/);
    await act(async () => change.open());
    await pass();
    await type('Son prénom', 'Zoé');
    await type('Son numéro', '06 39 98 04 56');
    await press(SAVE);
    expect(screen).toHavePathname('/help');
    expect(button(/^Écrire à Zoé/)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reads no number over the lock, and reads it once after the unlock', async () => {
    let fail = (_: Error): void => undefined;
    openURL.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const announce = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockReset();
    await keep();
    await open('/help');
    await press(WRITE);
    await act(async () => phoneLock.set(true));
    await act(async () => fail(new Error('Nothing opened.')));
    await pass();
    expect(announce).not.toHaveBeenCalled();
    await act(async () => phoneLock.set(false));
    expect(announce.mock.calls).toEqual([
      [expect.stringContaining('+33 6 39 98 01 23'), { queue: true }],
    ]);
    await act(async () => phoneLock.set(true));
    await act(async () => phoneLock.set(false));
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('shows nobody for a person who cannot be read, and leads to their screen', async () => {
    jest.spyOn(storage.trustedPerson, 'load').mockResolvedValueOnce(ok('unreadable'));
    await open('/help');
    expect(screen.queryByText('Ta personne de confiance')).toBeNull();
    expect(button(OFFER)).toBeOnTheScreen();
  });

  it('offers once to add someone, and shows them on the way back', async () => {
    await open('/help');
    expect(screen.getAllByRole('button', { name: OFFER })).toHaveLength(1);
    expect(placeOf(LINE)).toBeGreaterThanOrEqual(0);
    await press(OFFER);
    expect(screen).toHavePathname('/trusted-person');
    await type('Son prénom', 'Léa');
    await type('Son numéro', '06 39 98 01 23');
    await press(SAVE);
    expect(screen).toHavePathname('/help');
    expect(button(WRITE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
  });

  it('gives the numbers alone when storage does not answer or cannot be read', async () => {
    await keep();
    jest.spyOn(storage.trustedPerson, 'load').mockReturnValueOnce(new Promise(() => undefined));
    await open('/help');
    expect(button(LINE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
    await screen.unmount();
    jest.spyOn(storage.trustedPerson, 'load').mockResolvedValueOnce(err('storage-failed'));
    await open('/help');
    expect(button(LINE)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: WRITE })).toBeNull();
    expect(screen.queryByRole('button', { name: OFFER })).toBeNull();
  });
});
