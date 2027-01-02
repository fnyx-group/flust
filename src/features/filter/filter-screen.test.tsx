import { Slot, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Fragment, StrictMode, useEffect, useState, type PropsWithChildren, type Ref } from 'react';
import { AccessibilityInfo, AppState, Dimensions } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import type { NativeScreenTime } from '@/data/screen-time-bridge';
import { openStorage, type Storage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS, FILTER_WAIT_MS } from '@/domain/filter-request';
import { err } from '@/domain/result';
import type { ScreenTimeState } from '@/domain/screen-time';
import { readFilterClock } from '@/features/filter/filter-clock';
import { FilterScreen } from '@/features/filter/filter-screen';
import { ASKING_SHOWN_MS, DOUBT_READS, DOUBT_STEP_MS } from '@/features/filter/screen-time-keeper';
import { SEEN_MS } from '@/features/filter/use-last-failure';
import { useFilterStatus } from '@/features/filter/use-filter-status';
import { useFilterResume } from '@/features/filter/use-filter-resume';
import { useKeptAppsWatch } from '@/features/kept-apps/use-kept-apps';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { useRouter } from '@/features/navigation/use-router';
import { FilterStep } from '@/features/onboarding/steps/filter-step';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeScreenTime, hold, type FakePhone } from '@test/fakes/fake-screen-time';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The iPhone's filter screen and onboarding step, over the real database and hooks, with a stand-in
// for modules/flust-filter/ios.

const mockPhone: { module: NativeScreenTime | null; elapsed: number } = {
  module: null,
  elapsed: 3_600_000,
};

jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? mockPhone.module : actual.requireOptionalNativeModule(name),
  };
});
// The usual stand-in for a modal never says that it is gone.
const mockModal: { onDismiss: (() => void) | null } = { onDismiss: null };
type MockModalProps = PropsWithChildren<{ visible: boolean; onDismiss?: () => void }>;
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  function MockModal({ visible, onDismiss, children }: MockModalProps) {
    useEffect(() => {
      if (!visible) return;
      return () => {
        mockModal.onDismiss = onDismiss ?? null;
      };
    });
    return visible ? children : null;
  }
  return { __esModule: true, default: MockModal };
});
// Tells when the screen scrolls by itself.
const mockScrollToEnd = jest.fn();
type MockScrollViewProps = PropsWithChildren<{ ref?: Ref<{ scrollToEnd: () => void }> }>;
jest.mock('@/ui/scroll-view', () => {
  const { useImperativeHandle } = jest.requireActual<typeof import('react')>('react');
  return {
    ScrollView: ({ ref, children }: MockScrollViewProps) => {
      useImperativeHandle(ref, () => ({ scrollToEnd: mockScrollToEnd }));
      return children;
    },
  };
});
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockPhone.elapsed },
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const WHAT =
  "flust turns on Apple's adult filter and adds up to 45 sites. While it is on, you can't use private browsing in Safari.";
const ASKED = 'flust asked for access to Screen Time and is waiting for the answer.';
const CERTAIN_MS = DOUBT_READS * DOUBT_STEP_MS;
const i18n = createI18n('en');
const systemScreens = jest.fn();
let setLocked: (locked: boolean) => void = () => undefined;

const lock: LockApi = {
  settings: { enabled: false, delay: 0 },
  security: { kind: 'none' },
  paused: false,
  locked: false,
  applySettings: () => undefined,
  refreshSecurity: async () => ({ kind: 'none' }),
  withSystemScreen: (task) => {
    systemScreens();
    return task();
  },
  withFileDialog: (open) => open(),
  whenOpen: async () => true,
};

// flust covered by its lock, with the screens still mounted below.
function Lock({ children }: PropsWithChildren) {
  const [locked, set] = useState(false);
  useEffect(() => {
    setLocked = set;
  }, []);
  return <LockContext value={{ ...lock, locked }}>{children}</LockContext>;
}

function Resume({ children }: PropsWithChildren) {
  useFilterResume();
  useKeptAppsWatch();
  return children;
}

let goTo: (href: Href) => void = () => undefined;

function Layout() {
  const { navigate } = useRouter();
  useEffect(() => {
    goTo = navigate;
  }, [navigate]);
  return <Slot />;
}

// Another screen that shows the filter, as home does.
function Elsewhere() {
  useFilterStatus();
  return null;
}

let Mode: typeof StrictMode | typeof Fragment = Fragment;
const onBack = jest.fn();
const onContinue = jest.fn();

async function open(
  where: 'filter' | 'onboarding',
  state: Partial<ScreenTimeState> = {},
  prepare: (storage: Storage, phone: FakePhone) => Promise<unknown> = async () => undefined,
) {
  const { phone, native } = createFakeScreenTime(state);
  mockPhone.module = native;
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  await prepare(storage, phone);
  const wrapper = ({ children }: PropsWithChildren) => (
    <Mode>
      <I18nextProvider i18n={i18n}>
        <Lock>
          <StorageContext value={storage}>
            <Resume>{children}</Resume>
          </StorageContext>
        </Lock>
      </I18nextProvider>
    </Mode>
  );
  await renderRouter(
    {
      _layout: Layout,
      filter: FilterScreen,
      elsewhere: Elsewhere,
      onboarding: () => (
        <FilterStep progress={{ current: 5, total: 6 }} onBack={onBack} onContinue={onContinue} />
      ),
    },
    { initialUrl: `/${where}`, wrapper },
  );
  await pass(0);
  return { phone, storage };
}

const pass = (ms: number) =>
  act(async () => {
    mockPhone.elapsed += ms;
    await jest.advanceTimersByTimeAsync(ms);
  });

async function show(where: 'filter' | 'onboarding' | 'elsewhere') {
  await act(async () => goTo(`/${where}`));
  await pass(0);
}

// Leaves the screen and opens one, over the same filter.
async function reopen(where: 'filter' | 'onboarding') {
  await show('elsewhere');
  expect(screen.queryByText(ASKED)).toBeNull();
  await show(where);
}

const theSwitch = () => screen.getByRole('switch', { name: 'Filter' });

// The sheet leaves the screen: the system tells it on iOS.
async function sheetGone() {
  const { onDismiss } = mockModal;
  mockModal.onDismiss = null;
  await act(async () => onDismiss?.());
  await pass(0);
}

async function accept() {
  await fireEvent.press(screen.getByText('Turn on'));
  await sheetGone();
}

let announced: jest.SpyInstance;
beforeEach(() => {
  jest.useFakeTimers();
  onBack.mockClear();
  onContinue.mockClear();
  systemScreens.mockClear();
  announced = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => undefined)
    .mockClear();
});
afterEach(() => {
  Mode = Fragment;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const said = () => announced.mock.calls.map(([text]) => text as string);

// flust comes back to the foreground. Called before the screen opens.
function foreground() {
  const listeners: ((state: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    listeners.push(listener as (state: string) => void);
    return { remove: () => undefined };
  });
  return () => act(async () => listeners.forEach((listener) => listener('active')));
}

const HELD = { authorization: 'approved', policy: 'current' } as const;

const clock = () => {
  const now = readFilterClock();
  if (now === null) throw new Error('Expected a clock');
  return now;
};

// A request left with this much of its wait, as after flust was closed.
const requested = (leftMs: number) => async (storage: Storage) => {
  await storage.filter.saveRequest({ kind: 'filter', leftMs }, clock());
};

describe('the filter screen on an iPhone', () => {
  it('shows its switch, the one that keeps apps, what it does and does not do, and nothing of Android', async () => {
    await open('filter');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(
      screen.getAllByRole('switch').map((one) => one.props.accessibilityLabel as unknown),
    ).toEqual(['Filter', 'Keep apps from being deleted']);
    expect(screen.getByText(WHAT)).toBeOnTheScreen();
    expect(
      screen.getByText(/^Some sites can still get through.*turn on SafeSearch yourself\.$/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/^The filter can be removed in Settings/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Learn more', expanded: false }));
    expect(screen.getByText(/^The filter can be removed in Settings/)).toBeOnTheScreen();
    expect(screen.getByText(/^flust sends nothing/)).toBeOnTheScreen();
    expect(screen.queryByText(/YouTube|Quad9|Chrome|VPN|Android|Measure/)).toBeNull();
  });

  it('says that private browsing is disabled before anything is asked, then turns on', async () => {
    const { phone } = await open('filter');
    await fireEvent.press(theSwitch());
    await pass(0);
    expect(
      screen.getAllByText(/While it is on, you can't use private browsing in Safari/),
    ).toHaveLength(2);
    expect(phone.calls).not.toContain('requestAuthorization');

    // The system's dialog cannot show over a sheet still closing.
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(0);
    expect(phone.calls).not.toContain('requestAuthorization');

    await sheetGone();
    expect(systemScreens).toHaveBeenCalledTimes(1);
    expect(phone.policy).toBe('current');
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(theSwitch()).toBeChecked();
    expect(said()).toEqual(['The filter is on.']);
  });

  // The app lock would take the system's dialog for a departure.
  it('asks for the access on behalf of the kept apps as a screen of the system', async () => {
    const { phone } = await open('filter');
    await fireEvent.press(screen.getByRole('switch', { name: 'Keep apps from being deleted' }));
    await pass(0);
    expect(systemScreens).toHaveBeenCalledTimes(1);
    expect(phone.dialogs).toBe(1);
    expect(phone.keptApps).toBe('current');
  });

  it('asks for nothing when the person declines', async () => {
    const { phone } = await open('filter');
    await fireEvent.press(theSwitch());
    await pass(0);
    await fireEvent.press(screen.getByText('Not now'));
    await sheetGone();
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(theSwitch()).not.toBeChecked();
  });

  it('asks for nothing when the sheet never says that it is gone, and gives the switch back', async () => {
    const { phone } = await open('filter');
    await fireEvent.press(theSwitch());
    await pass(0);
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(5000);
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(screen.getByText("flust couldn't turn on the filter. Try again.")).toBeOnTheScreen();
    expect(theSwitch()).toBeEnabled();
  });

  it('says nothing of a dialog the person closed', async () => {
    const { phone } = await open('filter');
    phone.broken = { requestAuthorization: 'canceled' };
    await fireEvent.press(theSwitch());
    await pass(0);
    await accept();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
  });

  it.each([
    ['no-passcode', /no passcode. Set one in Settings/],
    ['no-account', /needs a valid Apple Account/],
    ['offline', /Check the connection/],
    ['restricted', /may manage it/],
    ['conflict', /Another parental control app/],
    ['unavailable', /couldn't turn on the filter. Try again/],
  ] as const)('says what to do after %s, and reads it out', async (code, text) => {
    const { phone } = await open('filter');
    phone.broken = { requestAuthorization: code };
    await fireEvent.press(theSwitch());
    await pass(0);
    await accept();
    await pass(SEEN_MS);
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(said()).toEqual([expect.stringMatching(text)]);
  });

  it('reads out the same failure at each try, once', async () => {
    const { phone } = await open('filter');
    phone.broken = { requestAuthorization: 'offline' };
    for (let time = 1; time <= 2; time += 1) {
      await fireEvent.press(theSwitch());
      await pass(0);
      await accept();
      await pass(SEEN_MS);
      expect(said()).toHaveLength(time);
    }
  });

  it('asks for nothing by itself when the access is gone, and says it before turning it back on', async () => {
    const { phone } = await open(
      'filter',
      { authorization: 'denied', policy: 'current' },
      (storage) => storage.filter.saveWanted(true),
    );
    expect(screen.getByText('Checking the filter.')).toBeOnTheScreen();
    expect(theSwitch()).toBeDisabled();
    await pass(CERTAIN_MS);
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
    expect(screen.getByText('flust no longer has access to Screen Time.')).toBeOnTheScreen();
    expect(said()).toEqual(["The filter isn't working right now."]);
    expect(new Set(phone.calls)).toEqual(new Set(['getState', 'getKeptApps']));

    await fireEvent.press(screen.getByText('Turn the filter back on'));
    await pass(0);
    expect(phone.calls).not.toContain('requestAuthorization');
    await accept();
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  it('says after the wait, aloud too, that it cannot confirm the filter', async () => {
    await open('filter', { authorization: 'not-determined', policy: 'current' });
    expect(said()).toEqual([]);
    await pass(CERTAIN_MS);
    expect(said()).toEqual(["flust can't confirm that the filter is protecting."]);
    expect(screen.getByRole('button', { name: 'Check access' })).toBeEnabled();
  });

  it('sees a removal in the Settings when flust comes back', async () => {
    const comeBack = foreground();
    const { phone } = await open('filter', { authorization: 'approved', policy: 'current' });
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();

    phone.policy = 'none';
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByText('The filter is no longer in Screen Time.')).toBeOnTheScreen();
    expect(said()).toEqual(["The filter isn't working right now."]);
  });

  it('offers to read again when Screen Time does not answer', async () => {
    const { phone } = await open(
      'filter',
      { authorization: 'approved', policy: 'current' },
      async (_, asleep) => {
        asleep.broken = { getState: 'unavailable' };
      },
    );
    expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
    expect(theSwitch()).toBeDisabled();
    announced.mockClear();
    const release = hold(phone, 'getState');
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.getByText('Checking the filter.')).toBeOnTheScreen();
    expect(said()).toEqual([]);

    release();
    await pass(0);
    expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
    expect(said()).toEqual(["flust can't tell whether the filter is on."]);

    phone.broken = {};
    await fireEvent.press(screen.getByText('Try again'));
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(said()).toHaveLength(2);
  });

  it('takes back a failure once the filter turns out to be on', async () => {
    const comeBack = foreground();
    const { phone } = await open('filter');
    phone.broken = { turnOn: 'not-applied' };
    await fireEvent.press(theSwitch());
    await pass(0);
    await accept();
    expect(screen.getByText("flust couldn't turn on the filter. Try again.")).toBeOnTheScreen();

    phone.policy = 'current';
    await comeBack();
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says that the filter stays on only while it reads as on', async () => {
    const comeBack = foreground();
    const { phone } = await open('filter', HELD, requested(FILTER_CONFIRM_MS / 2));
    expect(said()).toEqual([]);
    phone.broken = { turnOff: 'not-cleared', getState: 'unavailable' };
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await pass(0);
    expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "flust can't confirm that the filter is off.",
    );

    phone.broken = {};
    await comeBack();
    await pass(0);
    expect(screen.getByRole('alert')).toHaveTextContent(
      "The filter couldn't be turned off. It stays on.",
    );
  });

  describe('a turning off that flust cannot confirm', () => {
    const DOUBT = "flust can't confirm that the filter is off.";

    async function turnOffInDoubt() {
      const opened = await open(
        'filter',
        { authorization: 'not-determined', policy: 'current' },
        async (storage, phone) => {
          Object.assign(phone.withoutAccess, { reads: false, clears: false });
          await storage.filter.saveWanted(true);
          await requested(FILTER_CONFIRM_MS)(storage);
        },
      );
      await pass(CERTAIN_MS);
      announced.mockClear();
      await fireEvent.press(screen.getByText('Confirm'));
      await fireEvent.press(screen.getByText('Turn off'));
      await pass(0);
      return opened;
    }

    it('says it once, aloud too, with the switch off and no request left', async () => {
      const { storage } = await turnOffInDoubt();
      expect(screen.getAllByText(DOUBT)).toHaveLength(1);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([DOUBT]);
      expect(theSwitch()).not.toBeChecked();
      expect(unwrap(await storage.filter.loadRequest(clock))).toBeNull();
      await pass(60_000);
      expect(said()).toEqual([DOUBT]);
    });

    it('asks for the access only after a tap, with no sheet that offers to turn on, then finishes', async () => {
      const { phone } = await turnOffInDoubt();
      expect(phone.calls).not.toContain('requestAuthorization');
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(0);
      expect(systemScreens).toHaveBeenCalledTimes(1);
      expect(phone.calls).not.toContain('turnOn');
      expect(phone.policy).toBe('none');
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
      expect(said()).toEqual([DOUBT, 'The filter is off.']);
    });

    it('says that it waits for the answer when the access takes long', async () => {
      const { phone } = await turnOffInDoubt();
      const release = hold(phone, 'requestAuthorization');
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      await pass(ASKING_SHOWN_MS);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      release();
      await pass(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(said()).toEqual([DOUBT, ASKED, 'The filter is off.']);
    });

    it('still waits for the answer when the screen is left and opened again', async () => {
      const { phone } = await turnOffInDoubt();
      const release = hold(phone, 'requestAuthorization');
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(ASKING_SHOWN_MS);
      await reopen('filter');
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      expect(theSwitch()).toBeDisabled();
      expect(screen.queryByRole('button', { name: 'Check access' })).toBeNull();
      release();
      await pass(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
      expect(theSwitch()).toBeEnabled();
    });

    it('reads the doubt out again after another try that ends the same', async () => {
      const { phone } = await turnOffInDoubt();
      phone.access = 'removed';
      phone.answers = 'close';
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(0);
      expect(phone.dialogs).toBe(1);
      expect(screen.getByText(DOUBT)).toBeOnTheScreen();
      expect(said()).toEqual([DOUBT, DOUBT]);
    });

    it('takes one tap at a time', async () => {
      const { phone } = await turnOffInDoubt();
      const release = hold(phone, 'requestAuthorization');
      const button = screen.getByRole('button', { name: 'Check access' });
      const { onClick } = button.props as { onClick: (event: object) => void };
      await act(async () => {
        onClick({ stopPropagation: () => undefined });
        onClick({ stopPropagation: () => undefined });
      });
      await pass(0);
      expect(screen.queryByRole('button', { name: 'Check access' })).toBeNull();
      release();
      await pass(0);
      expect(phone.calls.filter((call) => call === 'requestAuthorization')).toHaveLength(1);
      expect(systemScreens).toHaveBeenCalledTimes(1);
    });

    it('offers no check while the filter is being turned on', async () => {
      const { phone } = await turnOffInDoubt();
      await fireEvent.press(theSwitch());
      await pass(0);
      const release = hold(phone, 'requestAuthorization');
      await accept();
      expect(screen.getByRole('button', { name: 'Check access' })).toBeDisabled();
      release();
      await pass(0);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    });

    it('says what to do when the access cannot be asked for', async () => {
      const { phone } = await turnOffInDoubt();
      phone.broken = { requestAuthorization: 'offline' };
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(0);
      expect(screen.getByRole('alert')).toHaveTextContent(/Check the connection/);
      expect(screen.getByText(DOUBT)).toBeOnTheScreen();
    });

    it('says it too when the screen was left before the answer', async () => {
      const { phone } = await turnOffInDoubt();
      const release = hold(phone, 'requestAuthorization');
      await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
      await pass(0);
      await show('elsewhere');
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(0);
      await show('filter');
      await pass(SEEN_MS);
      expect(screen.getByRole('alert')).toHaveTextContent(/Check the connection/);
      expect(screen.getByText(DOUBT)).toBeOnTheScreen();
      expect(said()).toEqual([DOUBT, expect.stringMatching(/Check the connection/)]);
    });
  });

  describe('a turning off that fails once the screen was left', () => {
    const STAYS_ON = "The filter couldn't be turned off. It stays on.";

    async function confirmAndLeave() {
      const opened = await open('filter', HELD, requested(FILTER_CONFIRM_MS / 2));
      const release = hold(opened.phone, 'turnOff');
      opened.phone.broken = { turnOff: 'not-cleared' };
      await fireEvent.press(screen.getByText('Confirm'));
      await fireEvent.press(screen.getByText('Turn off'));
      await pass(0);
      await show('elsewhere');
      return { ...opened, release };
    }

    it('says so the next time it opens, once and aloud, with the request still there', async () => {
      const { release } = await confirmAndLeave();
      release();
      await pass(0);
      expect(said()).toEqual([]);
      await show('filter');
      await pass(SEEN_MS);
      expect(screen.getByRole('alert')).toHaveTextContent(STAYS_ON);
      expect(screen.getByText('Confirm')).toBeOnTheScreen();
      expect(said()).toEqual([STAYS_ON]);
      await reopen('filter');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([STAYS_ON]);
    });

    it('does not say that the filter stays on when nothing tells', async () => {
      const { phone, release } = await confirmAndLeave();
      phone.broken = { turnOff: 'not-cleared', getState: 'unavailable' };
      release();
      await pass(0);
      await show('filter');
      expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
      expect(screen.getByRole('alert')).toHaveTextContent(
        "flust can't confirm that the filter is off.",
      );
    });

    // The screen opened again knows that the request is confirmed, and can no longer take it back.
    it('says nothing of it once the request is cancelled, which waits for the end', async () => {
      const { release } = await confirmAndLeave();
      await show('filter');
      const cancel = () => screen.getByRole('button', { name: 'Cancel the request' });
      expect(cancel()).toBeDisabled();
      release();
      await pass(0);
      expect(screen.getByRole('alert')).toHaveTextContent(STAYS_ON);
      await fireEvent.press(cancel());
      expect(screen.queryByRole('alert')).toBeNull();

      await reopen('filter');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([]);
    });

    it('says nothing of it once the request has expired', async () => {
      const { release } = await confirmAndLeave();
      release();
      await pass(FILTER_CONFIRM_MS);
      await show('filter');
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByText('Confirm')).toBeNull();
      expect(said()).toEqual([]);
    });
  });

  it('says that a request was not saved when the screen was left before', async () => {
    const lost = "The request wasn't saved. Nothing changed.";
    const { storage } = await open('filter', HELD);
    let fail: () => void = () => undefined;
    jest
      .spyOn(storage.filter, 'saveRequest')
      .mockReturnValueOnce(new Promise((resolve) => (fail = () => resolve(err('storage-failed')))));
    await fireEvent.press(theSwitch());
    await show('elsewhere');
    fail();
    await pass(0);
    await show('filter');
    await pass(SEEN_MS);
    expect(screen.getByRole('alert')).toHaveTextContent(lost);
    expect(theSwitch()).toBeChecked();
    expect(said()).toEqual([lost]);
  });

  it('shows no older failure to turn off from the request for the access until its end', async () => {
    const comeBack = foreground();
    const { phone } = await open('filter', HELD, requested(FILTER_CONFIRM_MS / 2));
    phone.broken = { turnOff: 'not-cleared' };
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await pass(0);
    phone.policy = 'none';
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.getByRole('alert')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Turn the filter back on'));
    await pass(0);
    const release = hold(phone, 'requestAuthorization');
    const applied = hold(phone, 'turnOn');
    await accept();
    expect(screen.queryByRole('alert')).toBeNull();
    await pass(ASKING_SHOWN_MS);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    release();
    await pass(0);
    expect(phone.calls).toContain('turnOn');
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    applied();
    await pass(0);
    // The request still waits for its confirmation.
    expect(screen.getByText('The filter stays on')).toBeOnTheScreen();
  });

  it('says that a filter turned off without the access can come back only while it is there', async () => {
    const back = 'It can come back if you give flust access to Screen Time again.';
    const comeBack = foreground();
    const { phone } = await open(
      'filter',
      { authorization: 'denied', policy: 'current' },
      async (storage, before) => {
        before.withoutAccess.clears = false;
        await storage.filter.saveWanted(true);
        await requested(FILTER_CONFIRM_MS)(storage);
      },
    );
    await pass(CERTAIN_MS);
    expect(screen.queryByText(back)).toBeNull();
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await pass(0);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.getByText(back)).toBeOnTheScreen();

    phone.policy = 'none';
    await comeBack();
    await pass(CERTAIN_MS);
    expect(screen.queryByText(back)).toBeNull();
  });

  describe('an access that settles long after the launch', () => {
    const LATE_MS = 5000;
    const readings = (phone: FakePhone) => phone.calls.filter((call) => call === 'getState').length;

    it('shows without leaving the screen, and is not read out again until it changes', async () => {
      const { phone } = await open('filter', {
        authorization: 'not-determined',
        policy: 'current',
      });
      await pass(CERTAIN_MS);
      const doubt = "flust can't confirm that the filter is protecting.";
      phone.calls.length = 0;
      await pass(4 * LATE_MS);
      expect(readings(phone)).toBe(4);
      expect(said()).toEqual([doubt]);

      phone.giveAccess({ seen: 'at-once' });
      await pass(LATE_MS);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
      expect(said()).toEqual([doubt, 'The filter is on.']);
      phone.calls.length = 0;
      await pass(4 * LATE_MS);
      expect(phone.calls).toEqual([]);
    });

    it('is read one reading at a time', async () => {
      const { phone } = await open('filter', {
        authorization: 'not-determined',
        policy: 'current',
      });
      await pass(CERTAIN_MS);
      phone.late = { getState: 2900 };
      phone.calls.length = 0;
      let most = 0;
      const { module } = mockPhone;
      let reading = 0;
      const read = module?.getState;
      if (module === null || read === undefined) throw new Error('Expected the module');
      module.getState = async () => {
        reading += 1;
        most = Math.max(most, reading);
        return read().finally(() => (reading -= 1));
      };
      await pass(6 * LATE_MS);
      expect(readings(phone)).toBeGreaterThan(3);
      expect(most).toBe(1);
    });

    it('is read as slowly while the filter shows as inactive', async () => {
      const { phone } = await open(
        'filter',
        { authorization: 'denied', policy: 'current' },
        (storage) => storage.filter.saveWanted(true),
      );
      await pass(CERTAIN_MS);
      expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
      phone.calls.length = 0;
      await pass(4 * LATE_MS);
      expect(readings(phone)).toBe(4);
      phone.giveAccess({ seen: 'at-once' });
      await pass(LATE_MS);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    });

    it('is not read when flust starts in the background, until it comes to the front', async () => {
      const { currentState } = AppState;
      AppState.currentState = 'background';
      const comeForward = foreground();
      const { phone } = await open('filter', {
        authorization: 'not-determined',
        policy: 'current',
      });
      await pass(CERTAIN_MS);
      phone.calls.length = 0;
      await pass(4 * LATE_MS);
      expect(phone.calls).toEqual([]);
      AppState.currentState = currentState;
      await comeForward();
      await pass(LATE_MS);
      expect(readings(phone)).toBe(2);
    });

    it.each(['background', 'inactive'])(
      'is not read while flust is %s, nor once the screen is gone',
      async (away) => {
        const listeners: ((state: string) => void)[] = [];
        jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
          listeners.push(listener as (state: string) => void);
          return { remove: () => void listeners.splice(listeners.indexOf(listener as never), 1) };
        });
        const { phone } = await open('filter', {
          authorization: 'not-determined',
          policy: 'current',
        });
        await pass(CERTAIN_MS);
        await act(async () => [...listeners].forEach((listener) => listener(away)));
        phone.calls.length = 0;
        await pass(4 * LATE_MS);
        expect(phone.calls).toEqual([]);

        await act(async () => [...listeners].forEach((listener) => listener('active')));
        await pass(LATE_MS);
        expect(readings(phone)).toBe(2);
        await screen.unmount();
        phone.calls.length = 0;
        await pass(4 * LATE_MS);
        expect(phone.calls).toEqual([]);
        expect(listeners).toEqual([]);
      },
    );
  });

  it('cannot take back a request once it is confirmed', async () => {
    const { phone } = await open('filter', HELD, requested(FILTER_CONFIRM_MS / 2));
    const cancel = () => screen.getByRole('button', { name: 'Cancel the request' });
    expect(cancel()).toBeEnabled();
    const release = hold(phone, 'turnOff');
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await pass(0);
    expect(phone.calls).toContain('turnOff');
    expect(cancel()).toBeDisabled();
    release();
    await pass(0);
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cancel the request' })).toBeNull();
  });

  it('lets a request be cancelled while something else is under way', async () => {
    const { phone } = await open(
      'filter',
      { authorization: 'not-determined', policy: 'current' },
      requested(FILTER_CONFIRM_MS + FILTER_WAIT_MS),
    );
    await pass(CERTAIN_MS);
    await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
    await pass(0);
    const release = hold(phone, 'requestAuthorization');
    await accept();
    expect(screen.getByRole('button', { name: 'Check access' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel the request' })).toBeEnabled();
    release();
    await pass(0);
  });

  it('takes one tap on "Check access", and no other while it asks', async () => {
    const { phone } = await open('filter', { authorization: 'not-determined', policy: 'current' });
    await pass(CERTAIN_MS);
    await fireEvent.press(screen.getByRole('button', { name: 'Check access' }));
    await pass(0);
    const release = hold(phone, 'requestAuthorization');
    await accept();
    expect(screen.getByRole('button', { name: 'Check access' })).toBeDisabled();
    release();
    await pass(0);
    expect(phone.calls.filter((call) => call === 'requestAuthorization')).toHaveLength(1);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  describe('while flust is locked', () => {
    const lockIt = (locked: boolean) => act(async () => setLocked(locked));
    const inactive = "The filter isn't working right now.";

    it('reads nothing over the lock screen, then once what shows after it', async () => {
      const comeBack = foreground();
      const { phone } = await open('filter', HELD);
      await lockIt(true);
      phone.policy = 'none';
      await comeBack();
      await pass(CERTAIN_MS);
      expect(screen.getByText(inactive)).toBeOnTheScreen();
      expect(said()).toEqual([]);
      await lockIt(false);
      expect(said()).toEqual([inactive]);
      await lockIt(true);
      await lockIt(false);
      expect(said()).toEqual([inactive]);
    });

    it('holds a failure to turn on, then reads it once', async () => {
      const { phone } = await open('filter');
      await fireEvent.press(theSwitch());
      await pass(0);
      const release = hold(phone, 'requestAuthorization');
      await accept();
      await lockIt(true);
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(0);
      expect(screen.getByRole('alert')).toHaveTextContent(/Check the connection/);
      expect(said()).toEqual([]);
      await pass(SEEN_MS);
      expect(said()).toEqual([]);
      await lockIt(false);
      await pass(SEEN_MS - 1);
      expect(said()).toEqual([]);
      await pass(1);
      expect(said()).toEqual([expect.stringMatching(/Check the connection/)]);
      await lockIt(true);
      await lockIt(false);
      await pass(SEEN_MS);
      expect(said()).toHaveLength(1);
    });

    it('reads nothing of a change that is over by the unlocking', async () => {
      const comeBack = foreground();
      const { phone } = await open('filter', HELD);
      await lockIt(true);
      phone.policy = 'none';
      await comeBack();
      await pass(CERTAIN_MS);
      phone.policy = 'current';
      await comeBack();
      await pass(0);
      await lockIt(false);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
      expect(said()).toEqual([]);
    });
  });

  it('does not read out a request that was there when the screen opened', async () => {
    await open('filter', HELD, requested(FILTER_CONFIRM_MS + FILTER_WAIT_MS / 2));
    expect(screen.getByLabelText('You can confirm in 10 min.')).toBeOnTheScreen();
    expect(said()).toEqual([]);
  });

  // The full flower and the check say that it protects, without a word.
  describe.each([1, 2])('at a text scale of %s', (fontScale) => {
    const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
    beforeEach(() => {
      const window = { width: 390, height: 844, scale: 2, fontScale };
      Dimensions.set({ window, screen: window });
    });
    afterEach(async () => {
      await screen.unmount();
      Dimensions.set(initial);
    });

    const wanted = (on: boolean) => (storage: Storage) => storage.filter.saveWanted(on);
    const never = async (_: Storage, phone: FakePhone) =>
      void (phone.broken = { getState: 'never' });
    it.each<[string, Partial<ScreenTimeState>, Parameters<typeof open>[2], number, boolean]>([
      ['on', HELD, undefined, 0, true],
      ['off', {}, undefined, 0, false],
      ['removed', { authorization: 'approved' }, wanted(true), CERTAIN_MS, false],
      ['unconfirmed', { policy: 'current' }, wanted(true), CERTAIN_MS, false],
      ['unconfirmed-off', { policy: 'current' }, wanted(false), CERTAIN_MS, false],
      ['checking', {}, never, 0, false],
      ['unknown', {}, never, 60_000, false],
    ])('looks on only while it is on: %s', async (state, given, prepare, wait, on) => {
      await open('filter', given, prepare);
      await pass(wait);
      const lines = state === 'removed' ? 'inactive' : state;
      const line = on ? 'filter.screenTime.on' : (`filter.status.${lines}` as 'filter.status.off');
      expect(screen.getByText(i18n.t(line))).toBeOnTheScreen();
      const drawn = JSON.stringify(screen.toJSON());
      expect(/"d":"[^"]{1000,}"/.test(drawn)).toBe(on && fontScale === 1);
      expect(drawn.includes('m9 12 2 2 4-4')).toBe(on);
    });
  });

  it('never says that a filter it cannot confirm stays on, even with a request', async () => {
    await open('filter', { policy: 'current' }, async (storage) => {
      await storage.filter.saveWanted(true);
      await requested(FILTER_CONFIRM_MS + FILTER_WAIT_MS / 2)(storage);
    });
    await pass(CERTAIN_MS);
    expect(screen.getByText(i18n.t('filter.status.unconfirmed'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Check access' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel the request' })).toBeEnabled();
    expect(screen.queryByText(/stays on|is on\./)).toBeNull();
  });

  it('cancels a request about a filter that is already off', async () => {
    const { storage } = await open('filter', {}, requested(FILTER_CONFIRM_MS / 2));
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(screen.queryByText('Confirm')).toBeNull();
    const left = await storage.filter.loadRequest(clock);
    expect(unwrap(left)).toBeNull();
  });

  // After an erase that could not clear it, or the restore of a backup.
  it('turns off a filter it did not know of only after the request, the wait and the confirmation', async () => {
    const { phone, storage } = await open('filter', {
      authorization: 'approved',
      policy: 'current',
    });
    expect(theSwitch()).toBeChecked();
    await fireEvent.press(theSwitch());
    await pass(0);
    expect(screen.getByLabelText('You can confirm in 20 min.')).toBeOnTheScreen();
    expect(said()).toEqual(['You asked to turn the filter off. You can confirm in 20 min.']);
    expect(phone.policy).toBe('current');

    for (let minute = 0; minute * 60_000 < FILTER_WAIT_MS; minute += 1) await pass(60_000);
    expect(phone.policy).toBe('current');
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await pass(0);
    expect(phone.policy).toBe('none');
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    expect(unwrap(await storage.filter.loadWanted())).toBe('off');
  });
});

// Apple's first dialog may take long to come, and flust cannot tell when it does.
describe.each(['filter', 'onboarding'] as const)('a request for the access from: %s', (where) => {
  async function ask() {
    const { phone } = await open(where);
    const release = hold(phone, 'requestAuthorization');
    if (where === 'filter') {
      await fireEvent.press(theSwitch());
      await pass(0);
      await accept();
    } else {
      await fireEvent.press(screen.getByText('Turn on'));
      await pass(0);
    }
    expect(phone.calls).toContain('requestAuthorization');
    return { phone, release };
  }

  it('says that it waits for the answer after a moment, once aloud, until the filter is on', async () => {
    const { release } = await ask();
    await pass(ASKING_SHOWN_MS - 1);
    expect(screen.queryByText(ASKED)).toBeNull();
    await pass(1);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    await pass(60_000);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    expect(said()).toEqual([ASKED]);

    release();
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(said()).toEqual([ASKED, 'The filter is on.']);
  });

  it('says nothing of it when the answer comes at once', async () => {
    const { release } = await ask();
    await pass(ASKING_SHOWN_MS - 1);
    release();
    await pass(2 * ASKING_SHOWN_MS);
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(said()).toEqual(['The filter is on.']);
  });

  it('no longer says it once answered, even before the access settles', async () => {
    const { phone, release } = await ask();
    phone.requestSettlesAfter = DOUBT_STEP_MS;
    await pass(ASKING_SHOWN_MS);
    release();
    await pass(0);
    expect(screen.queryByText('The filter is on.')).toBeNull();
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  it.each([
    ['the person closes the dialog', { answers: 'close' }, null],
    ['the person refuses', { answers: 'refuse' }, /^Without access to Screen Time/],
    ['the request fails', { broken: { requestAuthorization: 'offline' } }, /Check the connection/],
  ] as const)('no longer says it once %s', async (_, outcome, problem) => {
    const { phone, release } = await ask();
    await pass(ASKING_SHOWN_MS);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    Object.assign(phone, outcome);
    release();
    await pass(0);
    expect(screen.queryByText(ASKED)).toBeNull();
    await pass(SEEN_MS);
    if (problem === null) expect(screen.queryByRole('alert')).toBeNull();
    else expect(screen.getByRole('alert')).toHaveTextContent(problem);
    expect(said()).toEqual(problem === null ? [ASKED] : [ASKED, expect.stringMatching(problem)]);
    await pass(2 * ASKING_SHOWN_MS);
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  const control = (opened: 'filter' | 'onboarding') =>
    opened === 'filter' ? theSwitch() : screen.getByRole('button', { name: 'Turn on' });

  it.each(['filter', 'onboarding'] as const)(
    'is still under way when the person leaves and opens: %s',
    async (opened) => {
      const { phone, release } = await ask();
      await pass(ASKING_SHOWN_MS / 2);
      await reopen(opened);
      expect(control(opened)).toBeDisabled();
      expect(screen.queryByText(ASKED)).toBeNull();
      await pass(ASKING_SHOWN_MS / 2);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();

      // Shown at once, and not read out again.
      await reopen(opened);
      expect(screen.getByText(ASKED)).toBeOnTheScreen();
      expect(said()).toEqual([ASKED]);
      expect(control(opened)).toBeDisabled();
      await fireEvent.press(control(opened));
      await pass(0);

      phone.answers = 'close';
      release();
      await pass(0);
      expect(screen.queryByText(ASKED)).toBeNull();
      expect(control(opened)).toBeEnabled();
      expect(phone.calls.filter((call) => call === 'requestAuthorization')).toHaveLength(1);
    },
  );

  describe('that fails once the screen was left', () => {
    const OFFLINE = /Check the connection/;

    it.each([
      ['filter', Fragment],
      ['onboarding', Fragment],
      // React then mounts each screen twice.
      ['filter', StrictMode],
      ['onboarding', StrictMode],
    ] as const)(
      'says what to do the next time it opens: %s, once and aloud',
      async (opened, mode) => {
        Mode = mode;
        const { phone, release } = await ask();
        await pass(ASKING_SHOWN_MS);
        await show('elsewhere');
        phone.broken = { requestAuthorization: 'offline' };
        release();
        await pass(0);
        expect(said()).toEqual([ASKED]);

        await show(opened);
        await pass(SEEN_MS);
        expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
        expect(control(opened)).toBeEnabled();
        await pass(60_000);
        expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
        expect(said()).toEqual([ASKED, expect.stringMatching(OFFLINE)]);

        await reopen(opened);
        expect(screen.queryByRole('alert')).toBeNull();
        expect(said()).toHaveLength(2);
      },
    );

    it('says it on the screen opened again before the answer', async () => {
      const { phone, release } = await ask();
      await pass(ASKING_SHOWN_MS);
      await reopen(where);
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(0);
      await pass(SEEN_MS);
      expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);
      expect(said()).toEqual([ASKED, expect.stringMatching(OFFLINE)]);
    });

    it('reads it again when a later try fails the same way', async () => {
      const { phone, release } = await ask();
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(SEEN_MS);
      expect(said()).toEqual([expect.stringMatching(OFFLINE)]);
      await fireEvent.press(control(where));
      await pass(0);
      if (where === 'filter') await accept();
      await pass(SEEN_MS);
      expect(said()).toHaveLength(2);
    });

    it('says it only until the next try', async () => {
      const { phone, release } = await ask();
      await show('elsewhere');
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(0);
      await show(where);
      expect(screen.getByRole('alert')).toHaveTextContent(OFFLINE);

      phone.broken = {};
      const answer = hold(phone, 'requestAuthorization');
      await fireEvent.press(control(where));
      await pass(0);
      if (where === 'filter') await accept();
      expect(screen.queryByRole('alert')).toBeNull();
      answer();
      await pass(0);
      expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('says nothing of a dialog the person closed', async () => {
      const { phone, release } = await ask();
      await show('elsewhere');
      phone.answers = 'close';
      release();
      await pass(0);
      await show(where);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([]);
    });

    it('says nothing of it once the filter has read as on since', async () => {
      const comeBack = foreground();
      const { phone, release } = await ask();
      await show('elsewhere');
      phone.broken = { requestAuthorization: 'offline' };
      release();
      await pass(0);

      // On, then removed in the Settings, before the screen is opened again.
      phone.giveAccess({ seen: 'at-once' });
      phone.policy = 'current';
      await comeBack();
      await pass(0);
      phone.policy = 'none';
      await comeBack();
      await pass(CERTAIN_MS);
      await show(where);
      expect(screen.queryByRole('alert')).toBeNull();
      expect(said()).toEqual([]);
    });
  });

  it('reads nothing out once the screen is gone', async () => {
    await ask();
    await screen.unmount();
    await pass(2 * ASKING_SHOWN_MS);
    expect(said()).toEqual([]);
  });
});

describe('the filter step of the onboarding on an iPhone', () => {
  it('says that private browsing is disabled above the button, then turns on', async () => {
    const { phone } = await open('onboarding');
    expect(screen.getByText(WHAT)).toBeOnTheScreen();
    expect(screen.queryByText(/VPN|Quad9|SafeSearch/)).toBeNull();
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(0);
    expect(phone.policy).toBe('current');
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(said()).toEqual(['The filter is on.']);
    await fireEvent.press(screen.getByText('Continue'));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('brings into view that it waits for the answer, which a small screen would hide', async () => {
    mockScrollToEnd.mockClear();
    const { phone } = await open('onboarding');
    const release = hold(phone, 'requestAuthorization');
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(0);
    expect(mockScrollToEnd).not.toHaveBeenCalled();
    await pass(ASKING_SHOWN_MS);
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
    release();
    await pass(0);
    expect(mockScrollToEnd).toHaveBeenCalledTimes(1);
  });

  const button = (name: string) => screen.getByRole('button', { name });

  it('can be left while it waits for the answer, and only then', async () => {
    const { phone } = await open('onboarding');
    phone.requestSettlesAfter = DOUBT_STEP_MS;
    const release = hold(phone, 'requestAuthorization');
    await fireEvent.press(button('Turn on'));
    await pass(ASKING_SHOWN_MS - 1);
    expect(button('Not now')).toBeDisabled();
    expect(button('Back')).toBeDisabled();

    await pass(1);
    expect(button('Turn on')).toBeDisabled();
    expect(button('Not now')).toBeEnabled();
    await fireEvent.press(button('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByText(ASKED)).toBeOnTheScreen();

    // The answer came: the filter is about to turn on.
    release();
    await pass(0);
    expect(button('Not now')).toBeDisabled();
    expect(button('Back')).toBeDisabled();
    await pass(DOUBT_STEP_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  it('no longer waits after "Not now", and reads nothing out', async () => {
    const { phone } = await open('onboarding');
    const release = hold(phone, 'requestAuthorization');
    await fireEvent.press(button('Turn on'));
    await pass(ASKING_SHOWN_MS);
    await fireEvent.press(button('Not now'));
    await pass(0);
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(ASKED)).toBeNull();
    expect(button('Turn on')).toBeEnabled();

    release();
    await pass(CERTAIN_MS);
    expect(phone.policy).toBe('none');
    expect(button('Turn on')).toBeEnabled();
    expect(said()).toEqual([ASKED]);
  });

  it('says nothing after "Not now" of a request that then fails', async () => {
    const { phone } = await open('onboarding');
    const release = hold(phone, 'requestAuthorization');
    await fireEvent.press(button('Turn on'));
    await pass(ASKING_SHOWN_MS);
    await fireEvent.press(button('Not now'));
    await show('elsewhere');
    phone.broken = { requestAuthorization: 'offline' };
    release();
    await pass(0);
    for (const opened of ['onboarding', 'filter'] as const) {
      await show(opened);
      expect(screen.queryByRole('alert')).toBeNull();
    }
    expect(said()).toEqual([ASKED]);
  });

  it.each([
    ['Not now', 0],
    ['Back', 1],
  ])('after a failure left at once with "%s", says it %s more time', async (name, times) => {
    const { phone } = await open('onboarding');
    phone.broken = { requestAuthorization: 'offline' };
    await fireEvent.press(button('Turn on'));
    await pass(SEEN_MS / 2);
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(button(name));
    await show('elsewhere');
    await show('filter');
    await pass(SEEN_MS);
    expect(screen.queryAllByRole('alert')).toHaveLength(times);
    expect(said()).toHaveLength(times);
  });

  it('stays when "Not now" is tapped just after the answer, before the button is held', async () => {
    const { phone } = await open('onboarding');
    phone.requestSettlesAfter = DOUBT_STEP_MS;
    const release = hold(phone, 'requestAuthorization');
    await fireEvent.press(button('Turn on'));
    await pass(ASKING_SHOWN_MS);
    const drawn = button('Not now');
    await act(async () => {
      release();
      for (let turn = 0; turn < 50; turn += 1) await Promise.resolve();
      expect(drawn).toBeEnabled();
      void fireEvent.press(drawn);
    });
    expect(button('Not now')).toBeDisabled();
    expect(onContinue).not.toHaveBeenCalled();
    await pass(DOUBT_STEP_MS);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  it('says that it does not know when it cannot read what it turned on', async () => {
    const { phone } = await open('onboarding');
    const release = hold(phone, 'turnOn');
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(0);
    phone.broken = { getState: 'unavailable' };
    release();
    await pass(0);
    expect(screen.getByText("flust can't tell whether the filter is on.")).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(said()).toEqual(["flust can't tell whether the filter is on."]);
  });

  it('can wait, and asks for nothing then', async () => {
    const { phone } = await open('onboarding');
    await fireEvent.press(screen.getByText('Not now'));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(phone.calls).not.toContain('requestAuthorization');
  });

  it('says that it cannot confirm the filter an erase left', async () => {
    await open('onboarding', { authorization: 'not-determined', policy: 'current' });
    await pass(CERTAIN_MS);
    expect(
      screen.getByText("flust can't confirm that the filter is protecting."),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Turn on'));
    await pass(0);
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  });

  it('says that the filter an erase left is on', async () => {
    await open('onboarding', { authorization: 'approved', policy: 'current' });
    expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
    expect(screen.queryByText('Turn on')).toBeNull();
  });
});
