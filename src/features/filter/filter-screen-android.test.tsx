import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS } from '@/domain/filter-request';
import { readFilterClock } from '@/features/filter/filter-clock';
import { filterStatusChanged } from '@/features/filter/filter-changes';
import { FilterScreen } from '@/features/filter/filter-screen';
import type { NativeFilter } from '@/features/filter/filter-bridge';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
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
  consenting: async () => undefined as unknown,
  calls: [] as string[],
  startedStrict: [] as boolean[],
  statusReads: 0,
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
        enabled: mockPhone.running,
        stopReason: null,
        youtubeStrict: mockPhone.youtubeStrict,
        strictPrivateDns: false,
        otherVpn: false,
        alwaysOn: null,
        pausedIfUnused: null,
      };
    },
    requestConsent: async () => {
      mockPhone.calls.push('consent');
      await mockPhone.consenting();
      mockPhone.consent = true;
      return true;
    },
    start: async ({ youtubeStrict }) => {
      mockPhone.calls.push('start');
      mockPhone.startedStrict.push(youtubeStrict);
      mockPhone.running = true;
      return true;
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
};

async function open(
  where: 'filter' | 'onboarding',
  youtubeStrict = false,
  prepare: (storage: Storage) => Promise<unknown> = async () => undefined,
) {
  Object.assign(mockPhone, {
    consent: false,
    running: false,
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
      filter: FilterScreen,
      onboarding: () => (
        <FilterStep progress={{ current: 5, total: 6 }} onBack={jest.fn()} onContinue={jest.fn()} />
      ),
    },
    { initialUrl: `/${where}`, wrapper },
  );
  await settle();
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(0));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  mockPhone.consenting = async () => undefined;
  jest.useRealTimers();
});

it('shows both switches and what only Android has, and nothing of the iPhone', async () => {
  await open('filter');
  expect(screen.getAllByRole('switch')).toHaveLength(2);
  for (const text of [
    'The filter is off.',
    'Strict YouTube',
    'Blocks adult sites, AI porn and bypasses. Enforces SafeSearch on the main search engines.',
    'Allowed sites go encrypted through Quad9, DNS.SB or Cloudflare.',
    'Chrome not loading? In its settings, set secure DNS to Automatic.',
    'Always-on VPN',
    "Tap flust's gear, then turn on Always-on VPN.",
    'List licenses',
  ]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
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
      const now = readFilterClock();
      if (now === null) throw new Error('Expected a clock');
      await storage.filter.saveRequest({ kind: 'filter', leftMs: FILTER_CONFIRM_MS / 2 }, now);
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
  await open('onboarding');
  expect(screen.getByText('A filter for the whole phone')).toBeOnTheScreen();
  expect(screen.getByText(i18n.t('filter.disclosure.text'))).toBeOnTheScreen();
  expect(screen.queryByText(/Apple|Safari|Screen Time|iPhone/)).toBeNull();
  await fireEvent.press(screen.getByText('Accept and turn on'));
  await settle();
  expect(mockPhone.calls).toEqual(['consent', 'start']);
  expect(screen.getByText('The filter is on.')).toBeOnTheScreen();
});
