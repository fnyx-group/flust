import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { useState, type PropsWithChildren } from 'react';
import { I18nextProvider } from 'react-i18next';
import { AccessibilityInfo, AppState, Linking, Platform, type AppStateStatus } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import { DEFAULT_LOCK_SETTINGS, type LockSettings } from '@/domain/lock';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { err } from '@/domain/result';
import { MS_PER_MINUTE } from '@/domain/time';
import { DiscreetScreen } from '@/features/discreet/discreet-screen';
import { ErrorReportScreen } from '@/features/errors/error-report-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { authenticate, type DeviceSecurity } from '@/features/lock/local-auth';
import { LockSettingsScreen } from '@/features/lock/lock-settings-screen';
import { RemindersScreen } from '@/features/reminders/reminders-screen';
import { onReminderSyncRequest } from '@/features/reminders/sync-requests';
import { AboutScreen } from '@/features/settings/about-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { incrementAtOnce, pressAtOnce, tapOn } from '@test/at-once';
import { createFakeStorage } from '@test/fakes/fake-storage';

// What a person changes on the screens behind the settings, over the real database.

type Entries = Awaited<ReturnType<(typeof import('@/data/native'))['errorLog']['entries']>>;
const mockPhone = {
  permission: { granted: true, canAskAgain: true, neverAsked: false },
  answer: { granted: true, canAskAgain: true, neverAsked: false },
  asked: 0,
  closePrompt: async () => undefined as void,
  identity: 'default',
  identityFails: false,
  entries: [] as Entries,
  clearFails: false,
};
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => mockPhone.permission,
    requestPermission: async () => {
      mockPhone.asked += 1;
      mockPhone.permission = mockPhone.answer;
      await mockPhone.closePrompt();
      return mockPhone.answer;
    },
    clearDelivered: async () => undefined,
  },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticate: jest.fn(async () => 'success'),
}));
// What opens the share sheet.
const mockShare = jest.fn(async (_text: string) => true);
jest.mock('@/features/errors/share-report', () => ({
  shareReport: (text: string) => mockShare(text),
}));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: {
    elapsedMs: () => 1_000,
    identity: async () => mockPhone.identity,
    setIdentity: async (identity: string) => {
      if (mockPhone.identityFails) throw new Error('Not changed');
      mockPhone.identity = identity;
    },
  },
}));
jest.mock('@/data/native', () => ({
  cipherLibrary: () => null,
  errorLog: {
    entries: async () => mockPhone.entries,
    clear: async () => {
      if (mockPhone.clearFails) return { ok: false, error: 'failed' };
      mockPhone.entries = [];
      return { ok: true, value: undefined };
    },
  },
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ uses24hourClock: true }],
}));

const i18n = createI18n('en');
let storage: Storage;

type Lock = {
  settings?: LockSettings;
  security?: LockApi['security'];
  paused?: boolean;
  profileFails?: boolean;
  // The first read of their settings.
  remindersFail?: boolean;
  // The database of the test, as it was left.
  keepStorage?: boolean;
};

async function open(route: string, lock: Lock = {}) {
  if (lock.keepStorage !== true) {
    storage = unwrap(await openStorage(createFakeStorage().deps));
  }
  const security = lock.security ?? { kind: 'none' };
  if (lock.profileFails === true) {
    jest.spyOn(storage.profile, 'load').mockResolvedValue(err('storage-failed'));
  }
  if (lock.remindersFail === true) {
    jest.spyOn(storage.reminders, 'load').mockResolvedValueOnce(err('storage-failed'));
  }
  function Wrapper({ children }: PropsWithChildren) {
    const [settings, applySettings] = useState(lock.settings ?? DEFAULT_LOCK_SETTINGS);
    const api: LockApi = {
      settings,
      security,
      paused: lock.paused ?? false,
      locked: false,
      applySettings,
      refreshSecurity: async () => security,
      withSystemScreen: (task) => task(),
      withFileDialog: (task) => task(),
      whenOpen: async () => true,
    };
    return (
      <I18nextProvider i18n={i18n}>
        <LockContext value={api}>
          <StorageContext value={storage}>{children}</StorageContext>
        </LockContext>
      </I18nextProvider>
    );
  }
  await renderRouter(
    {
      about: AboutScreen,
      lock: LockSettingsScreen,
      reminders: RemindersScreen,
      discreet: DiscreetScreen,
      report: ErrorReportScreen,
    },
    { initialUrl: route, wrapper: Wrapper },
  );
  await settle();
}

const settle = () => act(async () => undefined);
async function press(role: 'button' | 'link' | 'radio' | 'switch', name: string | RegExp) {
  await fireEvent.press(screen.getByRole(role, { name }));
  await settle();
}
const radio = (name: string | RegExp) => screen.getByRole('radio', { name });
const inScroll = (host: ReturnType<typeof radio>) => {
  for (let parent = host.parent; parent !== null; parent = parent.parent) {
    if (parent.type === 'RCTScrollView') return true;
  }
  return false;
};

beforeEach(() => {
  Object.assign(mockPhone, {
    permission: { granted: true, canAskAgain: true, neverAsked: false },
    answer: { granted: true, canAskAgain: true, neverAsked: false },
    asked: 0,
    closePrompt: async () => undefined,
    identity: 'default',
    identityFails: false,
    entries: [],
    clearFails: false,
  });
});
afterEach(() => jest.restoreAllMocks());

describe('a link of About that cannot open', () => {
  const message = "The link didn't open. The address is fnyx-group.org/flust.";

  it('says the address to use by hand under its row, and aloud', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    const link = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No browser'));
    await open('/about');
    await press('link', 'Website');
    const failure = screen.getByRole('alert');
    expect(failure).toHaveTextContent(message);
    expect(
      within(failure.parent ?? failure).getByRole('link', { name: 'Website' }),
    ).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith(message);

    link.mockResolvedValue();
    await press('link', 'Website');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the lock', () => {
  const ON = { enabled: true, delay: MS_PER_MINUTE };

  it('saves the delay that is chosen, and shows it', async () => {
    await open('/lock', { settings: ON, security: { kind: 'passcode' } });
    expect(radio('After 1 min')).toBeChecked();
    await press('radio', 'After 5 min');
    expect(radio('After 5 min')).toBeChecked();
    expect(unwrap(await storage.lock.loadSettings())).toEqual({
      enabled: true,
      delay: 5 * MS_PER_MINUTE,
    });
  });

  it.each<[string, DeviceSecurity, string, number]>([
    ['a longer delay asks the phone', { kind: 'passcode' }, 'After 5 min', 1],
    ['a shorter delay asks nothing', { kind: 'passcode' }, 'Immediately', 0],
    ['a longer delay without a screen lock asks nothing', { kind: 'none' }, 'After 1 h', 0],
  ])('%s', async (_, security, delay, asked) => {
    jest.mocked(authenticate).mockClear();
    await open('/lock', { settings: ON, security });
    await press('radio', delay);
    expect(authenticate).toHaveBeenCalledTimes(asked);
    expect(radio(delay)).toBeChecked();
  });

  it('keeps the delay when the phone does not confirm a longer one, and says so', async () => {
    jest.mocked(authenticate).mockResolvedValueOnce('cancelled');
    await open('/lock', { settings: ON, security: { kind: 'passcode' } });
    unwrap(await storage.lock.saveSettings(ON));
    await press('radio', 'After 15 min');
    expect(screen.getByRole('alert')).toHaveTextContent('The delay stays the same.');
    expect(radio('After 1 min')).toBeChecked();
    expect(unwrap(await storage.lock.loadSettings())).toEqual(ON);

    await press('radio', 'Immediately');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(radio('Immediately')).toBeChecked();
  });

  it.each([
    ['on', ON, 'The lock stays on.'],
    ['off', DEFAULT_LOCK_SETTINGS, 'The lock stays off.'],
  ])('says that it stays %s when the phone does not confirm', async (_, settings, notice) => {
    jest.mocked(authenticate).mockResolvedValueOnce('cancelled');
    await open('/lock', { settings, security: { kind: 'passcode' } });
    await press('switch', 'Lock with passcode');
    expect(screen.getByRole('alert')).toHaveTextContent(notice);
    expect(unwrap(await storage.lock.loadSettings())).toEqual(DEFAULT_LOCK_SETTINGS);
  });

  it('turns off though a delay is tapped before the screen shows that it is busy', async () => {
    await open('/lock', { settings: ON, security: { kind: 'passcode' } });
    unwrap(await storage.lock.saveSettings(ON));
    await pressAtOnce(screen.getByRole('switch', { name: /^Lock/ }), radio('After 5 min'));
    await settle();
    expect(unwrap(await storage.lock.loadSettings())).toEqual({ ...ON, enabled: false });
    expect(screen.getByRole('switch', { name: /^Lock/ })).not.toBeChecked();
  });

  it('stays off when a delay is tapped once it is saved, before the screen shows it', async () => {
    await open('/lock', { settings: ON, security: { kind: 'passcode' } });
    unwrap(await storage.lock.saveSettings(ON));
    const turnOff = tapOn(screen.getByRole('switch', { name: /^Lock/ }));
    // A shorter delay asks the phone nothing, so nothing is drawn before it is saved.
    const chooseDelay = tapOn(radio('Immediately'));
    await act(async () => {
      turnOff();
      for (let turn = 0; turn < 100; turn += 1) await Promise.resolve();
      chooseDelay();
    });
    await settle();
    expect(unwrap(await storage.lock.loadSettings())).toEqual({ enabled: false, delay: 0 });
    expect(screen.getByRole('switch', { name: /^Lock/ })).not.toBeChecked();
  });

  it('can be turned off while it is paused, with no screen lock to ask', async () => {
    await open('/lock', { settings: ON, paused: true });
    expect(screen.getByRole('alert')).toHaveTextContent(
      /^The lock is paused, your phone no longer has/,
    );
    await press('switch', 'Lock flust');
    expect(screen.getByRole('switch', { name: 'Lock flust' })).not.toBeChecked();
    expect(unwrap(await storage.lock.loadSettings()).enabled).toBe(false);
  });
});

describe('the reminders', () => {
  it('say that they cannot be read, and try again', async () => {
    const failed = "Couldn't open your reminders.";
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
    await open('/reminders', { remindersFail: true });
    expect(screen.getByRole('alert')).toHaveTextContent(failed);
    // One read that takes its time: nothing says that it failed until it does.
    let answer: () => void = () => undefined;
    jest.spyOn(storage.reminders, 'load').mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (answer = resolve));
      return err('storage-failed');
    });
    await press('button', 'Try again');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await act(async () => answer());
    expect(screen.getByRole('alert')).toHaveTextContent(failed);
    expect(announce.mock.calls).toEqual([[failed], [failed]]);
    await press('button', 'Try again');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Evening check-in' })).toBeOnTheScreen();
  });

  it('save the time chosen on the wheels, and nothing after a cancel', async () => {
    await open('/reminders');
    await press('switch', /^Evening check-in/);
    const before = unwrap(await storage.reminders.load());
    const chooseHour = async (answer: 'Save' | 'Cancel') => {
      await press('button', /, reminder time, /);
      await fireEvent(screen.getByLabelText('Hours'), 'accessibilityAction', {
        nativeEvent: { actionName: 'increment' },
      });
      await press('button', answer);
    };
    await chooseHour('Cancel');
    expect(unwrap(await storage.reminders.load())).toEqual(before);
    await chooseHour('Save');
    const { checkIn } = before;
    expect(unwrap(await storage.reminders.load())).toEqual({
      ...before,
      checkIn: { ...checkIn, minute: checkIn.minute + 60 },
    });
    expect(
      screen.getByRole('button', { name: 'Evening check-in, reminder time, 22:00' }),
    ).toBeOnTheScreen();
  });

  it('save both wheels when they stop together', async () => {
    await open('/reminders');
    await press('switch', /^Evening check-in/);
    await press('button', /, reminder time, /);
    await incrementAtOnce(screen.getByLabelText('Hours'), screen.getByLabelText('Minutes'));
    await press('button', 'Save');
    expect(unwrap(await storage.reminders.load()).checkIn.minute).toBe(22 * 60 + 5);
  });

  it('count each row that a screen reader moves a wheel by', async () => {
    await open('/reminders');
    await press('switch', /^Evening check-in/);
    await press('button', /, reminder time, /);
    await incrementAtOnce(screen.getByLabelText('Hours'), screen.getByLabelText('Hours'));
    await press('button', 'Save');
    expect(unwrap(await storage.reminders.load()).checkIn.minute).toBe(23 * 60);
  });

  it('name the two moments that have a time, and say when the moments cannot be read', async () => {
    const hint =
      'First add "At night in bed" or "The weekend" to your hard moments, in Reasons and plans.';
    const failed = "Couldn't open your reasons and plans.";
    await open('/reminders');
    expect(screen.getByText(hint)).toBeOnTheScreen();
    expect(screen.queryByText(failed)).toBeNull();
    await screen.unmount();
    await open('/reminders', { profileFails: true });
    expect(screen.getByText(failed)).toBeOnTheScreen();
    expect(screen.queryByText(hint)).toBeNull();
  });

  const CHECK_IN = 'Evening check-in';
  const BLOCKED = 'Notifications from flust are blocked.';
  const checkIn = () => screen.getByRole('switch', { name: CHECK_IN });
  const stored = async () => unwrap(await storage.reminders.load()).checkIn.on;

  it('save and show a change, and ask for the reminders to be planned again', async () => {
    const planned = jest.fn();
    const stop = onReminderSyncRequest(planned);
    await open('/reminders');
    expect(screen.queryByText(BLOCKED)).toBeNull();
    await press('switch', CHECK_IN);
    expect(checkIn()).toBeChecked();
    expect(screen.getByRole('button', { name: /, reminder time, / })).toBeOnTheScreen();
    expect(await stored()).toBe(true);
    expect(planned).toHaveBeenCalledTimes(1);
    stop();
  });

  it('say no more that a change was not saved once another one is made', async () => {
    await open('/reminders');
    jest.spyOn(storage.reminders, 'save').mockResolvedValueOnce(err('storage-failed'));
    await press('switch', CHECK_IN);
    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
    await press('switch', 'New ranks');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('turned on faster than they are saved', () => {
    const ranks = () => screen.getByRole('switch', { name: 'New ranks' });
    const turnOnBoth = async () => {
      await pressAtOnce(checkIn(), ranks());
      await settle();
    };
    const on = async () => {
      const settings = unwrap(await storage.reminders.load());
      return [settings.checkIn.on, settings.ranks];
    };

    it('all stay on, on screen and in storage', async () => {
      await open('/reminders');
      await turnOnBoth();
      expect(checkIn()).toBeChecked();
      expect(ranks()).toBeChecked();
      expect(await on()).toEqual([true, true]);
    });

    it('leave out the one that was not saved', async () => {
      await open('/reminders');
      jest.spyOn(storage.reminders, 'save').mockResolvedValueOnce(err('storage-failed'));
      await turnOnBoth();
      expect(checkIn()).not.toBeChecked();
      expect(ranks()).toBeChecked();
      expect(await on()).toEqual([false, true]);
      // The second save went through, but the first choice is not there.
      expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
    });

    it('bring back none of the others once notifications are allowed', async () => {
      // flust comes back in front, and reads the permission, before the answer comes.
      const listeners: ((state: AppStateStatus) => void)[] = [];
      jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
        listeners.push(listener);
        return { remove: () => undefined };
      });
      mockPhone.closePrompt = async () => {
        for (const listener of listeners) listener('active');
        for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
      };
      await open('/reminders');
      const harderHours = { on: true, weekday: 1, minute: 19 * 60 + 30 } as const;
      unwrap(await storage.reminders.save({ ...DEFAULT_REMINDER_SETTINGS, harderHours }));
      await screen.unmount();
      mockPhone.permission = { granted: false, canAskAgain: true, neverAsked: false };
      await open('/reminders', { keepStorage: true });
      await turnOnBoth();
      expect(mockPhone.asked).toBe(1);
      expect(await on()).toEqual([true, true]);
      expect(unwrap(await storage.reminders.load()).harderHours?.on).toBe(false);
      expect(screen.getByRole('switch', { name: 'Hours from your statistics' })).not.toBeChecked();
    });
  });

  // Android reads as refused from the moment the prompt shows, and a sync would turn them off.
  it('store that the prompt waits for an answer, and ask nothing when they cannot', async () => {
    mockPhone.permission = { granted: false, canAskAgain: true, neverAsked: true };
    await open('/reminders');
    const save = jest.spyOn(storage.reminders, 'savePromptOpen');
    save.mockResolvedValueOnce(err('storage-failed'));
    await press('switch', CHECK_IN);
    expect(mockPhone.asked).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");

    await press('switch', CHECK_IN);
    expect(save.mock.calls).toEqual([[true], [true], [false]]);
    expect(mockPhone.asked).toBe(1);
  });

  it('list the one accepted from the statistics, to change its time or turn it off', async () => {
    await open('/reminders');
    expect(screen.queryByRole('switch', { name: 'Hours from your statistics' })).toBeNull();
    const accepted = {
      ...DEFAULT_REMINDER_SETTINGS,
      harderHours: { on: true, weekday: 1, minute: 19 * 60 + 30 },
    } as const;
    unwrap(await storage.reminders.save(accepted));
    await screen.unmount();
    await open('/reminders', { keepStorage: true });

    const reminder = () => screen.getByRole('switch', { name: 'Hours from your statistics' });
    expect(reminder()).toBeChecked();
    expect(screen.getByText('On Sundays.')).toBeOnTheScreen();
    await press('button', 'Hours from your statistics, reminder time, 19:30');
    const hours = screen.getByLabelText('Hours');
    await fireEvent(hours, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    await press('button', 'Save');
    expect(
      screen.getByRole('button', { name: 'Hours from your statistics, reminder time, 18:30' }),
    ).toBeOnTheScreen();
    expect(unwrap(await storage.reminders.load())).toEqual({
      ...accepted,
      harderHours: { on: true, weekday: 1, minute: 18 * 60 + 30 },
    });

    // Off, it stays in the list, to be turned on again.
    await press('switch', 'Hours from your statistics');
    expect(reminder()).not.toBeChecked();
    expect(screen.queryByRole('button', { name: /, reminder time, / })).toBeNull();
    expect(unwrap(await storage.reminders.load()).harderHours).toEqual({
      on: false,
      weekday: 1,
      minute: 18 * 60 + 30,
    });
  });

  it('names the reminder of each time, and moves a weekly one with its night', async () => {
    await open('/reminders');
    const settings = {
      ...DEFAULT_REMINDER_SETTINGS,
      checkIn: { on: true, minute: 21 * 60 },
      harderHours: { on: true, weekday: 7, minute: 23 * 60 + 30 },
    } as const;
    unwrap(await storage.reminders.save(settings));
    await screen.unmount();
    await open('/reminders', { keepStorage: true });
    expect(
      screen.getByRole('button', { name: 'Evening check-in, reminder time, 21:00' }),
    ).toBeOnTheScreen();
    expect(screen.getByText('On Saturdays.')).toBeOnTheScreen();

    await press('button', 'Hours from your statistics, reminder time, 23:30');
    for (let hour = 23; hour > 0; hour -= 1) {
      await fireEvent(screen.getByLabelText('Hours'), 'accessibilityAction', {
        nativeEvent: { actionName: 'decrement' },
      });
    }
    await press('button', 'Save');
    expect(screen.getByText('On Sundays.')).toBeOnTheScreen();
    expect(unwrap(await storage.reminders.load())).toEqual({
      ...settings,
      harderHours: { on: true, weekday: 1, minute: 30 },
    });
  });

  // The sync stores them as off at the next return to the app: until then, the screen must not say
  // that one will come.
  it('show as off while notifications are not allowed, whatever is stored', async () => {
    mockPhone.permission = { granted: false, canAskAgain: false, neverAsked: false };
    await open('/reminders');
    unwrap(
      await storage.reminders.save({
        checkIn: { on: true, minute: 21 * 60 },
        riskHours: true,
        ranks: true,
        harderHours: { on: true, weekday: 1, minute: 19 * 60 + 30 },
        checkInSince: 1,
      }),
    );
    await screen.unmount();
    await open('/reminders', { keepStorage: true });

    expect(await stored()).toBe(true);
    for (const reminder of screen.getAllByRole('switch')) expect(reminder).not.toBeChecked();
    expect(screen.queryByRole('button', { name: /, reminder time, / })).toBeNull();
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();
  });

  // A new phone used to read that its notifications were blocked, with a way to the settings.
  it('say nothing of a block before the phone was ever asked, and only once it is refused', async () => {
    mockPhone.permission = { granted: false, canAskAgain: true, neverAsked: true };
    mockPhone.answer = { granted: false, canAskAgain: false, neverAsked: false };
    await open('/reminders');
    expect(checkIn()).not.toBeChecked();
    expect(screen.queryByText(BLOCKED)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open settings' })).toBeNull();

    await press('switch', CHECK_IN);
    expect(mockPhone.asked).toBe(1);
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Open settings' })).toBeOnTheScreen();
  });

  it('stay off when the permission is refused, with the way to the settings', async () => {
    mockPhone.permission = { granted: false, canAskAgain: true, neverAsked: false };
    mockPhone.answer = { granted: false, canAskAgain: false, neverAsked: false };
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    await open('/reminders');
    await press('switch', CHECK_IN);
    expect(mockPhone.asked).toBe(1);
    expect(checkIn()).not.toBeChecked();
    expect(await stored()).toBe(false);
    expect(screen.getByText(BLOCKED)).toBeOnTheScreen();
    // Right under the switches: the look of a notification comes last.
    const drawn = JSON.stringify(screen.toJSON());
    expect(drawn.indexOf(BLOCKED)).toBeGreaterThan(drawn.indexOf('New ranks'));
    expect(drawn.lastIndexOf('Preview')).toBeGreaterThan(drawn.indexOf('Open settings'));
    await press('button', 'Open settings');
    expect(settings).toHaveBeenCalledTimes(1);

    // The system would show nothing more.
    await press('switch', CHECK_IN);
    expect(mockPhone.asked).toBe(1);
    expect(checkIn()).not.toBeChecked();
  });
});

describe('the discreet mode', () => {
  const apply = () => screen.getByRole('button', { name: 'Apply' });

  it('chooses with a tile, and changes nothing before "Apply"', async () => {
    await open('/discreet');
    expect(radio(/^flust/)).toBeChecked();
    expect(apply()).toBeDisabled();
    await press('radio', /^Notebook/);
    expect(radio(/^Notebook/)).toBeChecked();
    expect(mockPhone.identity).toBe('default');
    await press('button', 'Apply');
    expect(mockPhone.identity).toBe('discreet');
    expect(apply()).toBeDisabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // No text size and no screen may hide it: it comes right before the button, in the same scroll.
  it('says that flust closes, just above the button, on Android only', async () => {
    const warning = i18n.t('discreet.closes');
    await open('/discreet');
    expect(screen.queryByText(warning)).toBeNull();
    await screen.unmount();

    jest.replaceProperty(Platform, 'OS', 'android');
    await open('/discreet');
    expect(inScroll(screen.getByText(warning))).toBe(true);
    expect(inScroll(apply())).toBe(true);
    const shown = JSON.stringify(screen.toJSON());
    const between = shown.slice(shown.indexOf(warning) + warning.length, shown.indexOf('"Apply"'));
    expect(shown.indexOf(warning)).toBeLessThan(shown.indexOf('"Apply"'));
    expect(between).not.toMatch(/"children":\["[^"]+"\]/);
  });

  it('says that the change failed, and can try again', async () => {
    mockPhone.identityFails = true;
    await open('/discreet');
    await press('radio', /^Notebook/);
    await press('button', 'Apply');
    expect(screen.getByRole('alert')).toHaveTextContent("The icon didn't change. Try again.");
    expect(apply()).toBeEnabled();
  });
});

describe('the error report', () => {
  const entry = {
    at: Date.UTC(2026, 11, 20),
    kind: 'render',
    route: '/journal',
    name: 'TypeError',
    code: null,
    frames: ['NoteList@index.android.bundle:1:240221'],
  } as Entries[number];

  it('shares the very text it shows', async () => {
    mockPhone.entries = [entry];
    await open('/report');
    await press('button', 'Share this report');
    expect(mockShare).toHaveBeenCalledTimes(1);
    const [text] = mockShare.mock.lastCall as [string];
    expect(text).toContain('NoteList@index.android.bundle');
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  it('clears after a confirmation, from a button that does not scroll away', async () => {
    mockPhone.entries = Array.from({ length: 50 }, () => entry);
    await open('/report');
    const clear = screen.getByRole('button', { name: 'Clear the report' });
    expect(inScroll(clear)).toBe(false);
    expect(inScroll(screen.getByRole('button', { name: 'Share this report' }))).toBe(false);
    await fireEvent.press(clear);
    expect(mockPhone.entries).toHaveLength(50);
    await press('button', 'Clear');
    expect(mockPhone.entries).toHaveLength(0);
    expect(screen.getByText('No error has been recorded.')).toBeOnTheScreen();
    expect(screen.queryByText(/NoteList/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Clear the report' })).toBeNull();
  });

  it('says that it could not be cleared, and keeps it', async () => {
    mockPhone.entries = [entry];
    mockPhone.clearFails = true;
    await open('/report');
    await press('button', 'Clear the report');
    await press('button', 'Clear');
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/^Couldn't clear it/);
    expect(inScroll(alert)).toBe(false);
    expect(screen.getByText(/NoteList/)).toBeOnTheScreen();
  });
});
