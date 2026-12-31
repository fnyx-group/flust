import { Stack, type Href } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Dimensions } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS, type FilterRequestKind } from '@/domain/filter-request';
import { readFilterClock } from '@/features/filter/filter-clock';
import { filterStatusChanged } from '@/features/filter/filter-changes';
import { FilterScreen } from '@/features/filter/filter-screen';
import type { NativeFilter } from '@/features/filter/filter-bridge';
import { SEEN_MS } from '@/features/filter/use-last-failure';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { useRouter } from '@/features/navigation/use-router';
import { FilterStep } from '@/features/onboarding/steps/filter-step';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The same screens on Android, whose filter must not change with the iPhone's.

const mockPhone = {
  consent: false,
  running: false,
  youtubeStrict: false,
  strictPrivateDns: false,
  // The module cannot read its settings: a tunnel then runs with Strict YouTube.
  unread: false,
  consenting: async () => undefined as unknown,
  calls: [] as string[],
  startedStrict: [] as (boolean | null)[],
  statusReads: 0,
  starting: async () => true,
  stop: async () => undefined as unknown,
};

jest.mock('expo', () => {
  const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
  // Before the module that chooses the filter is loaded.
  Platform.OS = 'android';
  const actual = jest.requireActual<typeof import('expo')>('expo');
  const mockFilter: NativeFilter = {
    getStatus: () => {
      mockPhone.statusReads += 1;
      return {
        available: true,
        consent: mockPhone.consent,
        running: mockPhone.running,
        enabled: mockPhone.running || (mockPhone.unread ? null : false),
        stopReason: null,
        youtubeStrict: mockPhone.unread ? mockPhone.running || null : mockPhone.youtubeStrict,
        strictPrivateDns: mockPhone.strictPrivateDns,
        otherVpn: false,
        silence: null,
        alwaysOn: null,
        lockdown: null,
        pausedIfUnused: null,
      };
    },
    takePlace: async () => true,
    requestConsent: async () => {
      mockPhone.calls.push('consent');
      await mockPhone.consenting();
      mockPhone.consent = true;
      return true;
    },
    start: async ({ youtubeStrict }) => {
      mockPhone.calls.push('start');
      mockPhone.startedStrict.push(youtubeStrict);
      const started = await mockPhone.starting();
      if (started) mockPhone.running = true;
      return started;
    },
    stop: () => mockPhone.stop(),
    resume: async () => true,
    describe: async () => undefined,
    measure: async () => null,
    openUnusedAppSettings: async () => true,
  };
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? mockFilter : actual.requireOptionalNativeModule(name),
  };
});
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => 3_600_000 },
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const i18n = createI18n('en');
const lock: LockApi = {
  settings: { enabled: false, delay: 0 },
  security: { kind: 'none' },
  paused: false,
  locked: false,
  applySettings: () => undefined,
  refreshSecurity: async () => ({ kind: 'none' }),
  withSystemScreen: (task) => task(),
  withFileDialog: (open) => open(),
  whenOpen: async () => true,
};

let goTo: (href: Href) => void = () => undefined;
let goBack: () => void = () => undefined;

function Layout() {
  const { navigate, back } = useRouter();
  useEffect(() => {
    goTo = navigate;
    goBack = back;
  }, [navigate, back]);
  return <Stack />;
}

// Over the screen in front, which stays mounted under it, as after a tap on a reminder.
async function show(where: 'filter' | 'onboarding' | 'elsewhere') {
  await act(async () => goTo(`/${where}`));
  await settle();
}

async function open(
  where: 'filter' | 'onboarding',
  youtubeStrict = false,
  prepare: (storage: Storage) => Promise<unknown> = async () => undefined,
) {
  Object.assign(mockPhone, {
    consent: false,
    running: false,
    strictPrivateDns: false,
    unread: false,
    youtubeStrict,
    calls: [],
    startedStrict: [],
    statusReads: 0,
  });
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  await prepare(storage);
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <StorageContext value={storage}>{children}</StorageContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(
    {
      _layout: Layout,
      filter: FilterScreen,
      elsewhere: () => null,
      onboarding: () => (
        <FilterStep progress={{ current: 5, total: 6 }} onBack={jest.fn()} onContinue={jest.fn()} />
      ),
    },
    { initialUrl: `/${where}`, wrapper },
  );
  await settle();
}

async function readyToConfirm(storage: Storage, kind: FilterRequestKind) {
  const now = readFilterClock();
  if (now === null) throw new Error('Expected a clock');
  await storage.filter.saveRequest({ kind, leftMs: FILTER_CONFIRM_MS / 2 }, now);
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));
// The screen in front stays there long enough to be read.
const seen = () => act(async () => jest.advanceTimersByTimeAsync(SEEN_MS));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  mockPhone.consenting = async () => undefined;
  mockPhone.starting = async () => true;
  jest.useRealTimers();
});

it('shows both switches and what only Android has, and nothing of the iPhone', async () => {
  await open('filter');
  expect(screen.getAllByRole('switch')).toHaveLength(2);
  for (const text of [
    'The filter is off.',
    'Strict YouTube',
    'With the filter, the porn sites flust knows no longer open, AI porn sites included.',
    'Always-on VPN',
    'Tap the gear next to flust, then turn on Always-on VPN.',
    'Licenses for the lists',
  ]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  const details = [
    'Your search results are filtered too, on the main search engines.',
    "If you have another profile on this phone, such as a work profile or Secure Folder, it isn't filtered.",
    'If Chrome stops loading pages, go to its settings and set secure DNS to Automatic.',
    "When a site isn't blocked, flust asks Quad9, DNS.SB or Cloudflare for its address. The request is encrypted.",
    "Quad9 doesn't log IP addresses, DNS.SB says it logs no query and Cloudflare deletes truncated IP addresses within 25 hours. Quad9 and Cloudflare also block malware sites, DNS.SB doesn't.",
  ];
  for (const text of details) expect(screen.queryByText(text)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Learn more', expanded: false }));
  for (const text of details) expect(screen.getByText(text)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Learn more', expanded: true }));
  for (const text of details) expect(screen.queryByText(text)).toBeNull();
  expect(screen.queryByText(/Apple|Safari|Screen Time|iPhone/)).toBeNull();
});

it("shows Google Play's disclosure, then Android's dialog, then turns on", async () => {
  await open('filter');
  await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
  await settle();
  expect(screen.getByText(i18n.t('filter.disclosure.text'))).toBeOnTheScreen();
  expect(mockPhone.calls).toEqual([]);

  await fireEvent.press(screen.getByText('Accept and turn on'));
  await settle();
  expect(mockPhone.calls).toEqual(['consent', 'start']);
  expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
});

it.each([true, false])('keeps Strict YouTube as it was, %s, in the start', async (strict) => {
  await open('filter', strict);
  await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
  await settle();
  await fireEvent.press(screen.getByText('Accept and turn on'));
  await settle();
  expect(mockPhone.startedStrict).toEqual([strict]);
});

it("keeps the person on the onboarding step until Android's dialog is answered", async () => {
  let answer: (value?: unknown) => void = () => undefined;
  mockPhone.consenting = () => new Promise((resolve) => void (answer = resolve));
  await open('onboarding');
  await fireEvent.press(screen.getByText('Accept and turn on'));
  await act(async () => jest.advanceTimersByTimeAsync(60_000));
  for (const name of ['Accept and turn on', 'Not now', 'Back']) {
    expect(screen.getByRole('button', { name })).toBeDisabled();
  }

  answer();
  await settle();
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'Back' })).toBeEnabled();
});

// Each one is a native call: as many as before the iPhone had a filter.
it('reads the status once at each change, and once every two seconds', async () => {
  await open('filter');
  const reads = async (task: () => unknown) => {
    mockPhone.statusReads = 0;
    await act(async () => {
      await task();
    });
    return mockPhone.statusReads;
  };
  expect(mockPhone.statusReads).toBe(2);
  expect(await reads(filterStatusChanged)).toBe(1);
  expect(await reads(() => jest.advanceTimersByTimeAsync(10_000))).toBe(5);
});

it.each([
  ['works', async () => undefined, false],
  ['fails', () => Promise.reject(new Error('unreadable settings')), true],
])(
  'cannot take back a confirmed request while it is applied, and can again if it is still there: the call %s',
  async (_, end, stays) => {
    await open('filter', false, async (storage) => {
      mockPhone.running = true;
      await readyToConfirm(storage, 'filter');
    });
    let release: () => void = () => undefined;
    mockPhone.stop = async () => {
      await new Promise<void>((resolve) => (release = resolve));
      await end();
      mockPhone.running = false;
    };
    const cancel = () => screen.queryByRole('button', { name: 'Cancel the request' });
    expect(cancel()).toBeEnabled();
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await settle();
    expect(cancel()).toBeDisabled();
    await act(async () => release());
    await settle();
    if (stays) expect(cancel()).toBeEnabled();
    else expect(cancel()).toBeNull();
  },
);

// Held until `end` is called.
function held<T>() {
  let end: (value: T | PromiseLike<T>) => void = () => undefined;
  const promise = new Promise<T>((resolve) => (end = resolve));
  return { call: () => promise, end };
}

describe('a failure that comes once the screen is covered', () => {
  // On a phone, a tap on a reminder while Android's dialog is open should close it.
  it.each(['filter', 'onboarding'] as const)(
    'to give the consent shows the next time it opens, once: %s',
    async (where) => {
      const dialog = held<unknown>();
      mockPhone.consenting = dialog.call;
      await open(where);
      if (where === 'filter') {
        await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
        await settle();
      }
      await fireEvent.press(screen.getByText('Accept and turn on'));
      await settle();
      await show('elsewhere');
      dialog.end(Promise.reject(new Error('closed')));
      await settle();

      await show(where);
      expect(screen.getByRole('alert')).toHaveTextContent(
        "Without your consent, the filter can't start.",
      );
      await seen();
      await show('elsewhere');
      await show(where);
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );

  // Android may give the result of the dialog before the tap that closed it opens another screen.
  it('or just before is still there on the way back', async () => {
    const dialog = held<unknown>();
    mockPhone.consenting = dialog.call;
    await open('filter');
    await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
    await settle();
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await settle();
    dialog.end(Promise.reject(new Error('closed')));
    await settle();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await act(async () => jest.advanceTimersByTimeAsync(SEEN_MS - 1));
    await show('elsewhere');
    await seen();
    expect(screen.queryByRole('alert')).toBeNull();
    await act(async () => goBack());
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Without your consent, the filter can't start.",
    );
  });

  it.each([
    ['Not now', 0],
    ['Back', 1],
  ])('or just before, left at once with "%s", shows %s more time', async (name, times) => {
    mockPhone.consenting = () => Promise.reject(new Error('refused'));
    await open('onboarding');
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await act(async () => jest.advanceTimersByTimeAsync(SEEN_MS / 2));
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name }));
    await show('elsewhere');
    await show('filter');
    await seen();
    expect(screen.queryAllByRole('alert')).toHaveLength(times);
  });

  it.each([false, true])('to start shows only while the filter is not on: %s', async (on) => {
    const start = held<boolean>();
    mockPhone.starting = start.call;
    await open('filter');
    await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
    await settle();
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await settle();
    await show('elsewhere');
    start.end(false);
    await settle();
    mockPhone.running = on;
    await show('filter');
    if (on) expect(screen.queryByRole('alert')).toBeNull();
    else {
      expect(screen.getByRole('alert')).toHaveTextContent("The filter couldn't start. Try again.");
    }
  });

  it('to start does not come back once the filter was on and stops protecting', async () => {
    mockPhone.starting = async () => false;
    await open('filter');
    await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
    await settle();
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent("The filter couldn't start. Try again.");
    mockPhone.running = true;
    await act(async () => filterStatusChanged());
    expect(screen.queryByRole('alert')).toBeNull();
    mockPhone.strictPrivateDns = true;
    await act(async () => filterStatusChanged());
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('of an older try says nothing of the one under way', async () => {
    const first = held<unknown>();
    mockPhone.consenting = first.call;
    await open('onboarding');
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await settle();
    await show('elsewhere');
    await show('onboarding');
    mockPhone.consenting = held<unknown>().call;
    await fireEvent.press(screen.getByText('Accept and turn on'));
    // The module answers the first call as soon as it gets the second.
    first.end(Promise.reject(new Error('replaced')));
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['filter', 'on', "The filter couldn't be turned off. It stays on."],
    ['youtube', 'on', "Strict YouTube couldn't be turned off. It stays on."],
    ['filter', 'not protecting', "The filter couldn't be turned off."],
    ['youtube', 'not protecting', "Strict YouTube couldn't be turned off."],
  ] as const)(
    'to turn off shows the next time it opens, once: %s, %s',
    async (kind, state, text) => {
      const end = held<boolean>();
      mockPhone.starting = end.call;
      mockPhone.stop = async () => {
        if (!(await end.call())) throw new Error('unreadable settings');
      };
      await open('filter', true, async (storage) => {
        mockPhone.running = true;
        mockPhone.strictPrivateDns = state !== 'on';
        await readyToConfirm(storage, kind);
      });
      await fireEvent.press(screen.getByText('Confirm'));
      await fireEvent.press(screen.getByText('Turn off'));
      await settle();
      await show('elsewhere');
      end.end(false);
      await settle();
      await show('filter');
      expect(screen.getByRole('alert')).toHaveTextContent(text);
      expect(screen.getByText('Confirm')).toBeOnTheScreen();
      await seen();
      await show('elsewhere');
      await show('filter');
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );
});

describe('Strict YouTube that could not be turned on', () => {
  const FAILED = "Strict YouTube couldn't be turned on.";
  const youtube = () => {
    const switches = screen.getAllByRole('switch', { name: 'Strict YouTube' });
    return switches[switches.length - 1] as (typeof switches)[0];
  };

  async function turnOn() {
    const start = held<boolean>();
    mockPhone.starting = start.call;
    await open('filter', false, async () => {
      mockPhone.running = true;
    });
    await fireEvent.press(youtube());
    await settle();
    expect(mockPhone.startedStrict).toEqual([true]);
    return start;
  }

  it('says so on the open screen, until the next try', async () => {
    const start = await turnOn();
    start.end(false);
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
    expect(youtube()).toBeEnabled();
    expect(youtube()).not.toBeChecked();

    const again = held<boolean>();
    mockPhone.starting = again.call;
    await fireEvent.press(youtube());
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    mockPhone.youtubeStrict = true;
    again.end(true);
    await settle();
    expect(youtube()).toBeChecked();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so once on the screen opened again', async () => {
    const start = await turnOn();
    await show('elsewhere');
    start.end(false);
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    await show('filter');
    expect(screen.getByRole('alert')).toHaveTextContent(FAILED);
    await seen();
    await show('elsewhere');
    await show('filter');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is over when the filter is off by then', async () => {
    const start = await turnOn();
    mockPhone.running = false;
    start.end(false);
    await settle();
    expect(screen.getByText('The filter is off.')).toBeOnTheScreen();
    mockPhone.running = true;
    await act(async () => filterStatusChanged());
    expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('settings that cannot be read', () => {
  const UNREAD =
    "flust can't read the filter's settings. If you turn the filter on now, Strict YouTube turns on too.";
  const filterSwitch = () => screen.getByRole('switch', { name: 'Filter' });
  const youtubeSwitch = () => screen.getByRole('switch', { name: 'Strict YouTube' });

  async function openUnread(kind: FilterRequestKind | null) {
    let opened: Storage | null = null;
    await open('filter', false, async (storage) => {
      opened = storage;
      mockPhone.consent = true;
      mockPhone.unread = true;
      if (kind !== null) await readyToConfirm(storage, kind);
    });
    return opened as unknown as Storage;
  }

  // The screen said "The filter is off." and deleted the request.
  it.each(['filter', 'youtube'] as const)('keep a request about %s', async (kind) => {
    const storage = await openUnread(kind);
    expect(screen.getByText("The filter isn't working right now.")).toBeOnTheScreen();
    expect(screen.getByText(UNREAD)).toBeOnTheScreen();
    expect(screen.queryByText('The filter is off.')).toBeNull();
    expect(youtubeSwitch()).toBeDisabled();
    await act(async () => jest.advanceTimersByTimeAsync(4000));
    expect(screen.getByRole('button', { name: 'Cancel the request' })).toBeOnTheScreen();
    expect(unwrap(await storage.filter.loadRequest(readFilterClock))?.kind).toBe(kind);
  });

  it('let the person turn the filter on, with the level left to the module, and off', async () => {
    const storage = await openUnread(null);
    expect(filterSwitch()).toBeEnabled();
    expect(filterSwitch()).not.toBeChecked();
    await fireEvent.press(screen.getByText('Turn the filter on'));
    await settle();
    expect(mockPhone.startedStrict).toEqual([null]);
    expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
    expect(youtubeSwitch()).toBeChecked();

    // Turning it off takes the wait, then ends on what flust knows.
    mockPhone.stop = async () => void (mockPhone.running = false);
    await fireEvent.press(filterSwitch());
    await settle();
    expect(mockPhone.running).toBe(true);
    expect(screen.getByLabelText('You can confirm in 20 min.')).toBeOnTheScreen();
    expect(unwrap(await storage.filter.loadRequest(readFilterClock))?.kind).toBe('filter');
  });

  it('end a confirmed request on a filter that does not protect', async () => {
    mockPhone.stop = async () => void (mockPhone.running = false);
    await open('filter', false, async (storage) => {
      mockPhone.unread = true;
      mockPhone.running = true;
      await readyToConfirm(storage, 'filter');
    });
    await fireEvent.press(screen.getByText('Confirm'));
    await fireEvent.press(screen.getByText('Turn off'));
    await settle();
    expect(screen.getByText(UNREAD)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Cancel the request' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  // The module saved nothing, and no tunnel runs after its wait.
  it('say that the filter could not start, even once its screen was left', async () => {
    const start = held<boolean>();
    await openUnread(null);
    mockPhone.starting = start.call;
    await fireEvent.press(screen.getByText('Turn the filter on'));
    await settle();
    await show('elsewhere');
    start.end(false);
    await settle();
    await show('filter');
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('filter.failed'));
    expect(screen.getByText(UNREAD)).toBeOnTheScreen();
    expect(filterSwitch()).toBeEnabled();

    // A tunnel that runs after all: nothing failed.
    mockPhone.running = true;
    await act(async () => filterStatusChanged());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
  });

  it('never lower Strict YouTube from the onboarding', async () => {
    await open('onboarding', true, async () => {
      mockPhone.unread = true;
    });
    await fireEvent.press(screen.getByText('Accept and turn on'));
    await settle();
    expect(mockPhone.startedStrict).toEqual([null]);
  });
});

it('leaves the announcements to the live regions of Android', async () => {
  const announced = [
    jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions').mockClear(),
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear(),
  ];
  await open('filter');
  await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
  await settle();
  await fireEvent.press(screen.getByText('Accept and turn on'));
  await settle();
  expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
  for (const announce of announced) expect(announce).not.toHaveBeenCalled();
});

it('shows the disclosure in full in the onboarding', async () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const window = { width: 390, height: 844, scale: 2, fontScale: 1 };
  Dimensions.set({ window, screen: window });
  await open('onboarding');
  // The petals are filled with lines, in a long path, only once the filter is on.
  const filled = () => /"d":"[^"]{1000,}"/.test(JSON.stringify(screen.toJSON()));
  expect(filled()).toBe(false);
  expect(screen.getByText('A filter for the whole phone')).toBeOnTheScreen();
  expect(screen.getByText(i18n.t('filter.disclosure.text'))).toBeOnTheScreen();
  expect(screen.queryByText(/Apple|Safari|Screen Time|iPhone/)).toBeNull();
  await fireEvent.press(screen.getByText('Accept and turn on'));
  await settle();
  expect(mockPhone.calls).toEqual(['consent', 'start']);
  expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
  expect(filled()).toBe(true);
  Dimensions.set(initial);
});

it('draws the flower at 80 points at most, so that more of the disclosure shows', async () => {
  const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
  const drawnOn = async (height: number) => {
    const window = { width: 390, height, scale: 2, fontScale: 1 };
    Dimensions.set({ window, screen: window });
    await open('onboarding');
    const sizes = [...JSON.stringify(screen.toJSON()).matchAll(/"bbWidth":"?(\d+)/g)];
    await screen.unmount();
    return Math.max(...sizes.map(([, size]) => Number(size)));
  };
  expect(await drawnOn(932)).toBe(80);
  expect(await drawnOn(800)).toBe(68);
  // Only the icons are left.
  expect(await drawnOn(780)).toBeLessThan(40);
  Dimensions.set(initial);
});
