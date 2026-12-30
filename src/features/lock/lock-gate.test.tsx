import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Dimensions, StyleSheet, Text, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { openStorage } from '@/data/open-storage';
import { NO_ATTEMPTS, type Attempts } from '@/domain/lock';
import { MS_PER_HOUR, MS_PER_MINUTE } from '@/domain/time';
import type { AuthOutcome } from '@/features/lock/auth-outcome';
import {
  authenticateHoweverLate as authenticate,
  deviceSecurity,
  type DeviceSecurity,
} from '@/features/lock/local-auth';
import { LockGate } from '@/features/lock/lock-gate';
import { UNANSWERED_MS } from '@/features/lock/unanswered';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { largeTextScale, spacing } from '@/ui/theme';
import { unwrap } from '@test/arbitraries';
import { scrollOf } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { heightOf } from '@test/heights';

let mockElapsed = 3_600_000;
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
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

afterEach(() => jest.restoreAllMocks());

let listeners: ((state: string) => void)[] = [];
const go = (state: string) =>
  act(async () => [...listeners].forEach((listener) => listener(state)));
const unlock = () => screen.getByRole('button', { name: 'Enter passcode' });
const isLocked = () => screen.queryByRole('button', { name: 'Enter passcode' }) !== null;

async function launch(
  delay: number,
  attempts: Attempts = NO_ATTEMPTS,
  language: 'en' | 'fr' = 'en',
) {
  listeners = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const heard = listener as (state: string) => void;
    listeners.push(heard);
    return { remove: () => void (listeners = listeners.filter((other) => other !== heard)) };
  });
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  unwrap(await storage.lock.saveSettings({ enabled: true, delay }));
  unwrap(await storage.lock.saveAttempts(attempts, Date.now()));
  await render(
    <I18nextProvider i18n={createI18n(language)}>
      <StorageContext value={storage}>
        <SafeAreaProvider
          initialMetrics={{
            frame: { x: 0, y: 0, width: 375, height: 667 },
            insets: { top: 0, right: 0, bottom: 0, left: 0 },
          }}
        >
          <LockGate>
            <Text>Private</Text>
          </LockGate>
        </SafeAreaProvider>
      </StorageContext>
    </I18nextProvider>,
  );
  await act(async () => undefined);
  return storage;
}

// The lock can come while flust is in the background, where no prompt may open by itself.
it('locks an app that left again at once, and asks only once it is tapped', async () => {
  await launch(MS_PER_MINUTE);
  await fireEvent.press(unlock());
  expect(screen.getByText('Private')).toBeOnTheScreen();
  expect(authenticate).toHaveBeenCalledTimes(1);

  let answer: (security: DeviceSecurity) => void = () => undefined;
  jest.mocked(deviceSecurity).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await go('background');
  mockElapsed += MS_PER_HOUR;
  await go('active');
  expect(isLocked()).toBe(false);
  await go('background');
  await act(async () => answer({ kind: 'passcode' }));
  expect(unlock()).toBeOnTheScreen();
  mockElapsed += 2_000;
  await go('active');
  expect(unlock()).toBeOnTheScreen();
  expect(authenticate).toHaveBeenCalledTimes(1);

  await fireEvent.press(unlock());
  expect(authenticate).toHaveBeenCalledTimes(2);
  expect(isLocked()).toBe(false);
});

it.each([
  ['before the prompt', [{ kind: 'none' }]],
  ['once the prompt says so', [{ kind: 'passcode' }, { kind: 'none' }]],
] as const)('opens without a screen lock and clears the attempts, %s', async (_, readings) => {
  const storage = await launch(MS_PER_MINUTE, { failures: 1, waitMs: 0 });
  for (const reading of readings) jest.mocked(deviceSecurity).mockResolvedValueOnce(reading);
  jest.mocked(authenticate).mockClear();
  if (readings.length > 1) jest.mocked(authenticate).mockResolvedValueOnce('unavailable');
  await fireEvent.press(unlock());
  expect(screen.getByText('Private')).toBeOnTheScreen();
  expect(authenticate).toHaveBeenCalledTimes(readings.length - 1);
  expect(unwrap(await storage.lock.loadAttempts(Date.now()))).toEqual(NO_ATTEMPTS);
});

describe('when the system does not answer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });
  afterEach(() => jest.useRealTimers());

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  // The next prompt answers only when told to.
  function holdPrompt() {
    let answer: (outcome: AuthOutcome) => void = () => undefined;
    jest.mocked(authenticate).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    return (outcome: AuthOutcome) => act(async () => answer(outcome));
  }

  function holdReading() {
    let answer: (security: DeviceSecurity) => void = () => undefined;
    jest.mocked(deviceSecurity).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    return (security: DeviceSecurity) => act(async () => answer(security));
  }

  it('offers the button again, opens nothing and adds nothing to the wait', async () => {
    const storage = await launch(MS_PER_MINUTE);
    holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS - 1);
    expect(unlock()).toBeDisabled();
    await wait(1);
    expect(unlock()).toBeEnabled();
    expect(screen.queryByText('Private')).toBeNull();
    expect(unwrap(await storage.lock.loadAttempts(Date.now()))).toEqual(NO_ATTEMPTS);
  });

  it('does not give up while the prompt keeps flust from being active', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await go('inactive');
    await wait(MS_PER_HOUR);
    expect(unlock()).toBeDisabled();
    await go('active');
    await answer('success');
    expect(screen.getByText('Private')).toBeOnTheScreen();
  });

  it('opens on an answer that comes after a stay in the background, as the passcode does', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await go('background');
    await go('active');
    await answer('success');
    expect(screen.getByText('Private')).toBeOnTheScreen();
    expect(isLocked()).toBe(false);
  });

  it('ignores the success meant for a lock screen that has gone since', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await go('background');
    jest.mocked(deviceSecurity).mockResolvedValueOnce({ kind: 'none' });
    await go('active');
    expect(isLocked()).toBe(false);
    await go('background');
    mockElapsed += MS_PER_HOUR;
    await go('active');
    expect(isLocked()).toBe(true);
    await answer('success');
    expect(isLocked()).toBe(true);
  });

  it('covers and locks at once as chosen, after an attempt that never answered', async () => {
    await launch(0);
    holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await fireEvent.press(unlock());
    expect(isLocked()).toBe(false);
    await go('background');
    expect(screen.getByLabelText('Hidden')).toBeOnTheScreen();
    mockElapsed += 1;
    await go('active');
    expect(isLocked()).toBe(true);
  });

  it('opens on a late success while the same lock screen still waits', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await answer('success');
    expect(screen.getByText('Private')).toBeOnTheScreen();
  });

  it('ignores a late success once flust has left', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await go('background');
    await go('active');
    await answer('success');
    expect(isLocked()).toBe(true);
    expect(screen.queryByText('Private')).toBeNull();
  });

  it('ignores a late success once flust was opened and locked again', async () => {
    await launch(0);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await fireEvent.press(unlock());
    await go('background');
    mockElapsed += 1;
    await go('active');
    expect(isLocked()).toBe(true);
    await answer('success');
    expect(isLocked()).toBe(true);
  });

  it('listens to the new attempt only, while it runs', async () => {
    const storage = await launch(MS_PER_MINUTE);
    const answerFirst = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    const answerSecond = holdPrompt();
    await fireEvent.press(unlock());
    await answerFirst('cancelled');
    expect(unlock()).toBeDisabled();
    expect(unwrap(await storage.lock.loadAttempts(Date.now()))).toEqual(NO_ATTEMPTS);
    await answerSecond('success');
    expect(screen.getByText('Private')).toBeOnTheScreen();
  });

  it('does not open on the success of an attempt that another one replaced', async () => {
    await launch(MS_PER_MINUTE);
    const answerFirst = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    holdPrompt();
    await fireEvent.press(unlock());
    await answerFirst('success');
    expect(isLocked()).toBe(true);
  });

  it('counts a late failure while no other attempt was made', async () => {
    const storage = await launch(MS_PER_MINUTE);
    const answer = holdPrompt();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await answer('failed');
    expect(unwrap(await storage.lock.loadAttempts(Date.now())).failures).toBe(1);
  });

  it('offers the button again when the screen lock cannot be read, and opens no late prompt', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdReading();
    await fireEvent.press(unlock());
    expect(unlock()).toBeDisabled();
    await wait(UNANSWERED_MS);
    expect(unlock()).toBeEnabled();
    await answer({ kind: 'passcode' });
    expect(authenticate).not.toHaveBeenCalled();
    await fireEvent.press(unlock());
    expect(screen.getByText('Private')).toBeOnTheScreen();
  });

  it('still judges a long absence after an old reading without a screen lock', async () => {
    await launch(MS_PER_MINUTE);
    const answerOld = holdReading();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    await go('background');
    mockElapsed += MS_PER_HOUR;
    const answerNew = holdReading();
    await go('active');
    await answerOld({ kind: 'none' });
    await answerNew({ kind: 'passcode' });
    expect(isLocked()).toBe(true);
  });

  it('does not open on an old reading without a screen lock, after a newer one with it', async () => {
    await launch(MS_PER_MINUTE);
    const answer = holdReading();
    await fireEvent.press(unlock());
    await wait(UNANSWERED_MS);
    holdPrompt();
    await fireEvent.press(unlock());
    await answer({ kind: 'none' });
    expect(isLocked()).toBe(true);
    expect(screen.queryByText('Private')).toBeNull();
  });
});

// Nothing jumps when flust comes back and asks: the cover then gives way to the lock screen.
it('has its mark at the same place under the cover', async () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const window = { width: 390, height: 844, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
  const lockup = () => {
    const host = screen.getByRole('header', { name: 'flust', includeHiddenElements: true }).parent;
    const drawings = JSON.stringify(host?.toJSON()).match(/"bbHeight":"?\d+/g);
    return { style: StyleSheet.flatten(host?.props.style as ViewStyle), drawings };
  };
  await launch(0);
  const locked = lockup();
  expect(locked.style?.paddingTop).toBeGreaterThan(0);
  expect(locked.drawings).toHaveLength(1);
  await fireEvent.press(unlock());
  await act(async () => undefined);
  expect(screen.getByText('Private')).toBeOnTheScreen();
  await go('background');
  expect(screen.getByLabelText('Hidden')).toBeOnTheScreen();
  expect(lockup()).toEqual(locked);
  await act(async () => Dimensions.set(initial));
});

// The buttons keep their room under the cover, unseen, or the wave would change height.
it.each([
  ['biometric', 'Unlock', 1],
  ['passcode', 'Enter passcode', 1],
  ['biometric', 'Unlock', 1.5],
] as const)('leaves the wave the same room under the cover, %s', async (kind, main, fontScale) => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const window = { width: 390, height: 844, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  // What is over and under the wave.
  const taken = () => {
    const wave = screen.getByTestId('lock-wave', { includeHiddenElements: true });
    const others = wave.parent?.children.filter((part) => part !== wave) ?? [];
    return others.map((part) =>
      typeof part === 'string' ? 0 : heightOf(part, window.width - 2 * spacing.screen, fontScale),
    );
  };
  jest.mocked(deviceSecurity).mockResolvedValue({ kind } as DeviceSecurity);
  await launch(0);
  const locked = taken();
  expect(locked).toHaveLength(2);
  await fireEvent.press(screen.getByRole('button', { name: main }));
  await act(async () => undefined);
  await go('background');
  expect(screen.getByLabelText('Hidden')).toBeOnTheScreen();
  expect(screen.queryAllByRole('button')).toEqual([]);
  // With large text, the sign that more is below has its room outside the scroll.
  expect(taken()).toEqual(fontScale === 1 ? locked : [...locked, spacing.m]);
  jest.mocked(deviceSecurity).mockResolvedValue({ kind: 'passcode' });
  await act(async () => Dimensions.set(initial));
});

describe('the lock screen', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  function scrolls(name: string): boolean {
    let host = button(name).parent;
    while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
    return host !== null;
  }

  // The smallest iPhone, where the room between the bars is 488 points high, in French, whose texts are
  // longer.
  const SMALL = { width: 320, height: 568, scale: 2 };
  const ROOM = 488;
  const UNLOCKS = ['Déverrouiller', 'Entrer le code'];
  const HELP = "Besoin d'aide ?";

  describe('on a small phone during a wait', () => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    afterEach(() => act(async () => Dimensions.set(initial)));

    async function heightAt(fontScale: number) {
      Dimensions.set({ window: { ...SMALL, fontScale }, screen: { ...SMALL, fontScale } });
      jest.mocked(deviceSecurity).mockResolvedValueOnce({ kind: 'biometric' } as DeviceSecurity);
      await launch(0, { failures: 5, waitMs: 30_000 }, 'fr');
      expect(screen.getByText('Réessaie dans 30 s.')).toBeOnTheScreen();
      for (const name of UNLOCKS) expect(button(name)).toBeDisabled();
      expect(button(HELP)).toBeEnabled();
      const buttons = button(HELP).parent;
      if (buttons === null) throw new Error('No buttons.');
      return heightOf(buttons, SMALL.width - 2 * spacing.screen, fontScale);
    }

    it('keeps every button in view up to the size where they scroll', async () => {
      expect(await heightAt(largeTextScale)).toBeLessThan(ROOM);
      for (const name of [...UNLOCKS, HELP]) expect(scrolls(name)).toBe(false);
    });

    it('scrolls to all of them at the largest text, and shows that there is more', async () => {
      // With the lockup over them.
      const height = (await heightAt(2.76)) + 280;
      expect(height).toBeGreaterThan(ROOM);
      for (const name of [...UNLOCKS, HELP]) expect(scrolls(name)).toBe(true);
      const more = () => screen.queryByTestId('more-below', { includeHiddenElements: true });
      const scroll = scrollOf(button(HELP));
      await fireEvent(scroll, 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 280, height: ROOM } },
      });
      await fireEvent(scroll, 'contentSizeChange', 280, height);
      expect(more()).not.toBeNull();
      await fireEvent.scroll(scroll, {
        nativeEvent: { contentOffset: { x: 0, y: height - ROOM } },
      });
      expect(more()).toBeNull();
    });
  });

  it('says what to do after too many attempts', async () => {
    await launch(0);
    jest.mocked(authenticate).mockResolvedValueOnce('lockout');
    await fireEvent.press(unlock());
    const message = screen.getByText('Too many attempts. Unlock the phone, then try again.');
    expect(message.props.accessibilityLiveRegion).toBe('polite');
    expect(isLocked()).toBe(true);
  });

  it('hides everything under an opaque cover that says only that it hides', async () => {
    await launch(MS_PER_MINUTE);
    await fireEvent.press(unlock());
    await act(async () => undefined);
    await go('background');
    const cover = screen.getByLabelText('Hidden');
    let screenOf = cover.parent;
    const backgroundOf = (host: typeof screenOf) =>
      StyleSheet.flatten(host?.props.style as ViewStyle)?.backgroundColor;
    while (screenOf !== null && backgroundOf(screenOf) === undefined) screenOf = screenOf.parent;
    expect(backgroundOf(screenOf)).toMatch(/^#[0-9A-F]{6}$/);
    expect(StyleSheet.flatten(screenOf?.props.style as ViewStyle)?.flex).toBe(1);
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(screen.getByText('Locked', { includeHiddenElements: true })).toHaveStyle({
      opacity: 0,
    });
    // The buttons only hold their room.
    const buttons = screen.getAllByRole('button', { includeHiddenElements: true });
    expect(buttons).toHaveLength(2);
    for (const held of buttons) {
      expect(held).toBeDisabled();
      const wrapper = held.parent?.parent;
      expect(wrapper).toHaveStyle({ opacity: 0 });
      expect(wrapper?.props.pointerEvents).toBe('none');
    }
  });
});
