import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, BackHandler, Linking, Text } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage } from '@/data/open-storage';
import { parseTrustedPerson } from '@/domain/trusted-person';
import type { AuthOutcome } from '@/features/lock/auth-outcome';
import { hold, onReleased, takeHeld } from '@/features/lock/held-navigation';
import {
  authenticateHoweverLate as authenticate,
  deviceSecurity,
  type DeviceSecurity,
} from '@/features/lock/local-auth';
import { LockGate } from '@/features/lock/lock-gate';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';

import { unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';
import { touch } from './touch';

// The help numbers opened from the real lock: within reach of anyone, and nothing else is.

let mockElapsed = 3_600_000;
jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockElapsed },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticateHoweverLate: jest.fn(async () => 'success'),
  deviceSecurity: jest.fn(async () => ({ kind: 'passcode' })),
}));
jest.mock('@/features/lock/privacy-screen', () => ({ protectScreen: () => undefined }));
jest.mock('@/features/errors/launch-context', () => ({
  useFirstScreenShown: () => () => undefined,
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'fr', regionCode: 'BE' }],
}));

const LINE = /^Appeler le 0 8 0 0 3 2 1 2 3/;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const isLocked = () => screen.queryByRole('button', { name: 'Entrer le code' }) !== null;
const helps = () => screen.queryByRole('button', { name: LINE }) !== null;
const pass = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

let listeners: ((state: string) => void)[] = [];
const go = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));

// The back button of Android, which asks the last to listen first, until one answers.
type BackAnswer = Parameters<typeof BackHandler.addEventListener>[1];
const BACK = { timeStamp: 0 } as Parameters<BackAnswer>[0];
let backs: BackAnswer[] = [];
const systemBack = () => act(async () => void [...backs].reverse().some((answer) => answer(BACK)));

async function launch() {
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(await storage.lock.saveSettings({ enabled: true, delay: 0 }));
  const written = { name: 'Zoélie', number: '06 39 98 01 23', message: '' };
  unwrap(await storage.trustedPerson.save(unwrap(parseTrustedPerson(written))));
  await render(
    <I18nextProvider i18n={createI18n('fr')}>
      <StorageContext value={storage}>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 667 },
            insets: { top: 0, right: 0, bottom: 0, left: 0 },
          }}
        >
          <LockGate>
            <Text>Privé</Text>
          </LockGate>
        </SafeAreaProvider>
      </StorageContext>
    </I18nextProvider>,
  );
  await pass(1_000);
  return storage;
}

async function leaveAndComeBack() {
  await go('background');
  mockElapsed += 1;
  await go('active');
}

async function openHelp() {
  await fireEvent.press(button("Besoin d'aide ?"));
  await pass(1_000);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.mocked(authenticate).mockReset().mockResolvedValue('success');
  jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined);
  listeners = [];
  backs = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: string) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, answer) => {
    backs.push(answer);
    return { remove: () => void (backs = backs.filter((other) => other !== answer)) };
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  ['at launch', false],
  ['over an app already open', true],
])('the help on the lock screen %s', (_, relocked) => {
  beforeEach(async () => {
    await launch();
    if (relocked) {
      await fireEvent.press(button('Entrer le code'));
      expect(screen.getByText('Privé')).toBeOnTheScreen();
      await leaveAndComeBack();
    }
    expect(isLocked()).toBe(true);
    await openHelp();
  });

  it("shows the numbers of the phone's country, and nothing of the person", () => {
    expect(screen.queryByText(/Zoélie|39 98|personne de confiance/)).toBeNull();
    expect(helps()).toBe(true);
    expect(button('Pays, Belgique')).toBeOnTheScreen();
    expect(screen.queryByText('Privé')).toBeNull();
    expect(authenticate).toHaveBeenCalledTimes(relocked ? 1 : 0);
  });

  it.each([
    ['its own back button', () => fireEvent.press(button('Retour'))],
    ['the back button of Android', systemBack],
  ])('goes back to the lock with %s, and no further', async (__, back) => {
    await back();
    expect(helps()).toBe(false);
    expect(isLocked()).toBe(true);
    await systemBack();
    expect(isLocked()).toBe(true);
    expect(screen.queryByText('Privé')).toBeNull();
  });

  it('is still there after a call, over a lock still closed', async () => {
    await fireEvent.press(button(LINE));
    expect(Linking.openURL).toHaveBeenCalledWith('tel:080032123');
    await leaveAndComeBack();
    expect(helps()).toBe(true);
    expect(screen.queryByText('Privé')).toBeNull();
    await fireEvent.press(button('Retour'));
    expect(isLocked()).toBe(true);
  });

  it('opens the list of the countries', async () => {
    await fireEvent.press(button('Pays, Belgique'));
    await fireEvent.press(screen.getByRole('radio', { name: 'France' }));
    expect(button(/^Appeler le 3 1 1 4/)).toBeOnTheScreen();
  });
});

it('holds a notification tapped meanwhile until the unlock', async () => {
  await launch();
  const released = jest.fn();
  const stop = onReleased(released);
  await openHelp();
  hold('/check-in');
  await fireEvent.press(button('Retour'));
  expect(released).not.toHaveBeenCalled();
  await fireEvent.press(button('Entrer le code'));
  expect(released).toHaveBeenCalledTimes(1);
  takeHeld();
  stop();
});

it('calls nobody for a second tap meant for the button that opened it', async () => {
  await launch();
  await fireEvent.press(button("Besoin d'aide ?"));
  await touch(button(LINE));
  expect(Linking.openURL).not.toHaveBeenCalled();
  await pass(1_000);
  await touch(button(LINE));
  expect(Linking.openURL).toHaveBeenCalledTimes(1);
});

// Its prompt was only late: whoever reads the help did not ask to open flust then.
it('is not taken away by the late answer of an unlock given up', async () => {
  let answer: (outcome: AuthOutcome) => void = () => undefined;
  await launch();
  jest.mocked(authenticate).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await fireEvent.press(button('Entrer le code'));
  await pass(UNANSWERED_MS);
  await openHelp();
  await act(async () => answer('success'));
  expect(helps()).toBe(true);
  await fireEvent.press(button('Retour'));
  expect(button('Entrer le code')).toBeEnabled();
  expect(screen.queryByText('Privé')).toBeNull();
});

// Otherwise the code, then the help, then a cancel would be an attempt without any wait.
it('does not open while an attempt runs, which counts as any other', async () => {
  await launch();
  jest.mocked(authenticate).mockResolvedValue('cancelled');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let answer: (security: DeviceSecurity) => void = () => undefined;
    jest.mocked(deviceSecurity).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const [code, help] = [button('Entrer le code'), button("Besoin d'aide ?")];
    // Before anything is drawn again, then once it is.
    await act(async () => {
      await Promise.all([fireEvent.press(code), fireEvent.press(help)]);
    });
    expect(helps()).toBe(false);
    expect(button("Besoin d'aide ?")).toBeDisabled();
    await act(async () => answer({ kind: 'passcode' }));
    expect(button("Besoin d'aide ?")).toBeEnabled();
  }
  expect(authenticate).toHaveBeenCalledTimes(3);
  expect(screen.getByText('Réessaie dans 30 s.')).toBeOnTheScreen();
});

it.each(['cancelled', 'failed'] as const)(
  'counts an attempt given up that ends late, over the help: %s',
  async (outcome) => {
    const storage = await launch();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      let answer: (late: AuthOutcome) => void = () => undefined;
      jest.mocked(authenticate).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await fireEvent.press(button('Entrer le code'));
      await pass(UNANSWERED_MS);
      await openHelp();
      await act(async () => answer(outcome));
      expect(helps()).toBe(true);
      expect(unwrap(await storage.lock.loadAttempts(Date.now())).failures).toBe(attempt);
      await fireEvent.press(button('Retour'));
    }
    expect(button('Entrer le code')).toBeDisabled();
  },
);

it('stays within reach during the wait between two attempts, which goes on under it', async () => {
  await launch();
  jest.mocked(authenticate).mockResolvedValue('cancelled');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await fireEvent.press(button('Entrer le code'));
  }
  jest.mocked(authenticate).mockResolvedValue('success');
  expect(button('Entrer le code')).toBeDisabled();
  await openHelp();
  expect(helps()).toBe(true);
  await act(async () => {
    mockElapsed += 30_000;
    await jest.advanceTimersByTimeAsync(30_000);
  });
  await fireEvent.press(button('Retour'));
  expect(button('Entrer le code')).toBeEnabled();
});
