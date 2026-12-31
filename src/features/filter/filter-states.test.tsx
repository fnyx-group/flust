import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { AccessibilityInfo, Dimensions, Linking, Text } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage } from '@/data/open-storage';
import { FILTER_CONFIRM_MS, type FilterRequest } from '@/domain/filter-request';
import type { VpnFilterStatus } from '@/domain/filter-state';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/domain/time';
import type { NativeFilter } from '@/features/filter/filter-bridge';
import { readFilterClock } from '@/features/filter/filter-clock';
import { FilterScreen } from '@/features/filter/filter-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// What the filter screen shows of each state of the Android filter, and of a request to weaken it.
// filter-screen-android.test.tsx has what it does, and filter-screen.test.tsx the iPhone.

const ON: VpnFilterStatus = {
  available: true,
  consent: true,
  running: true,
  enabled: true,
  stopReason: null,
  youtubeStrict: true,
  strictPrivateDns: false,
  otherVpn: false,
  silence: null,
  alwaysOn: true,
  lockdown: false,
  pausedIfUnused: false,
};
const mockPhone = {
  status: ON,
  elapsed: 3_600_000,
  start: async () => true as boolean,
};
const mockUnusedApps = jest.fn(async () => true);

jest.mock('expo', () => {
  const { Platform } = jest.requireActual<typeof import('react-native')>('react-native');
  // Before the module that chooses the filter is loaded.
  Platform.OS = 'android';
  const actual = jest.requireActual<typeof import('expo')>('expo');
  const mockFilter: NativeFilter = {
    getStatus: () => mockPhone.status,
    takePlace: async () => true,
    requestConsent: async () => true,
    start: () => mockPhone.start(),
    stop: async () => undefined,
    resume: async () => true,
    describe: async () => undefined,
    measure: async () => null,
    openUnusedAppSettings: () => mockUnusedApps(),
  };
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? mockFilter : actual.requireOptionalNativeModule(name),
  };
});
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => mockPhone.elapsed },
}));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const i18n = createI18n('en');
const lock = { locked: false } as LockApi;
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };

function setWindow(width: number, height: number, fontScale: number) {
  const window = { width, height, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

const pass = (ms: number) =>
  act(async () => {
    mockPhone.elapsed += ms;
    await jest.advanceTimersByTimeAsync(ms);
  });

async function open(status: Partial<VpnFilterStatus> = {}, request: FilterRequest | null = null) {
  mockPhone.status = { ...ON, ...status };
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  const now = readFilterClock();
  if (now === null) throw new Error('Expected a clock');
  if (request !== null) await storage.filter.saveRequest(request, now);
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <StorageContext value={storage}>{children}</StorageContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(
    { filter: FilterScreen, licenses: () => <Text>Licenses</Text> },
    { initialUrl: '/filter', wrapper },
  );
  await pass(0);
}

const waiting = (kind: FilterRequest['kind'], ms: number) => ({
  kind,
  leftMs: FILTER_CONFIRM_MS + ms,
});
const title = (name: string) => screen.queryByRole('header', { name });
const drawn = () => JSON.stringify(screen.toJSON());
// The flower filled with lines, or the wave: the outline and the icons are far shorter.
const drawings = () => drawn().match(/"d":"[^"]{1000,}"/g)?.length ?? 0;
// The check in the shield of the icons.
const CHECK = 'm9 12 2 2 4-4';
const button = (name: string) => screen.queryByRole('button', { name });

beforeEach(() => {
  setWindow(390, 844, 1);
  jest.useFakeTimers();
  mockUnusedApps.mockClear();
  mockPhone.start = async () => true;
});
afterEach(() => {
  Dimensions.set(initial);
  jest.useRealTimers();
});

describe('the state', () => {
  const STOPPED = { running: false } as const;
  it.each<[string, Partial<VpnFilterStatus>, string, string | null, string | null]>([
    ['on', {}, 'The filter protects this phone.', null, null],
    ['off', { ...STOPPED, enabled: false }, 'The filter is off.', null, null],
    ['strict Private DNS', { strictPrivateDns: true }, '', 'private-dns', 'Open the settings'],
    ['another VPN', { ...STOPPED, otherVpn: true }, '', 'other-vpn', 'Turn the filter back on'],
    ['no consent', { ...STOPPED, consent: false }, '', 'consent', 'Turn the filter back on'],
    ['cut', { ...STOPPED, stopReason: 'revoked' }, '', 'vpn-off', 'Turn the filter back on'],
    [
      'not resumed',
      { ...STOPPED, stopReason: 'boot-deferred' },
      '',
      'boot-deferred',
      'Turn the filter back on',
    ],
    ['stopped', STOPPED, '', 'stopped', 'Turn the filter back on'],
    ['unreadable lists', { ...STOPPED, stopReason: 'lists' }, '', 'lists', null],
    [
      'unread settings',
      { ...STOPPED, enabled: null, youtubeStrict: null },
      '',
      'settings',
      'Turn the filter on',
    ],
  ])('%s says why and what to do', async (_, status, line, reason, action) => {
    await open(status);
    expect(title('Filter')).toBeOnTheScreen();
    expect(screen.getByText(line || "The filter isn't working right now.")).toBeOnTheScreen();
    const texts = i18n.getResource('en', 'translation', 'filter.inactive') as object;
    for (const [name, { text }] of Object.entries(texts) as [string, { text: string }][]) {
      expect(screen.queryAllByText(text)).toHaveLength(name === reason ? 1 : 0);
    }
    for (const name of ['Open the settings', 'Turn the filter back on', 'Turn the filter on']) {
      expect(button(name) !== null).toBe(name === action);
    }
    expect(button('Cancel the request')).toBeNull();
  });

  it('says that no resolver answers, what to do, and never that it protects', async () => {
    await open({ silence: 'no-answer' });
    expect(screen.getByText('The filter gets no answer.')).toBeOnTheScreen();
    expect(screen.getByText(/try another network\. flust keeps trying/)).toBeOnTheScreen();
    expect(button('Open the settings')).toBeOnTheScreen();
    expect(screen.queryByText('The filter protects this phone.')).toBeNull();
    expect(screen.getByRole('switch', { name: 'Filter' })).toBeChecked();

    mockPhone.status = { ...ON, silence: 'offline' };
    await pass(2_000);
    expect(screen.getByText('No network.')).toBeOnTheScreen();
    expect(button('Open the settings')).toBeNull();

    mockPhone.status = ON;
    await pass(2_000);
    expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
  });

  it('says how to get the internet back when Android refuses what is not the VPN', async () => {
    const settings = jest.spyOn(Linking, 'sendIntent').mockResolvedValue();
    await open({ lockdown: true });
    expect(screen.getByText('Android cuts off the internet on this phone.')).toBeOnTheScreen();
    expect(screen.getByText(/turn off "Block connections without VPN"\./)).toBeOnTheScreen();
    expect(screen.queryByText('The filter protects this phone.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open the settings' }));
    expect(settings).toHaveBeenCalledWith('android.settings.VPN_SETTINGS');
  });

  it('says to leave that option off until always-on is on, and what is not filtered', async () => {
    const leave = 'Leave "Block connections without VPN" off, or nothing will load.';
    await open({ alwaysOn: false });
    expect(screen.getByText(leave)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Learn more' }));
    expect(screen.getByText(/^If you have another profile on this phone,/)).toBeOnTheScreen();
    await screen.unmount();
    await open();
    expect(screen.queryByText(leave)).toBeNull();
  });

  // The full flower and the check say that it protects, without a word.
  it.each([1, 2])('looks on only while it is on, at a text scale of %s', async (fontScale) => {
    setWindow(390, 844, fontScale);
    const looks = () => ({
      full: drawings() > 0,
      checked: drawn().includes(CHECK),
    });
    await open();
    expect(looks()).toEqual({ full: fontScale === 1, checked: true });
    for (const status of [
      { ...STOPPED, enabled: false },
      STOPPED,
      { strictPrivateDns: true },
      { silence: 'no-answer' } as const,
      { silence: 'offline' } as const,
      { lockdown: true },
      { ...STOPPED, enabled: null, youtubeStrict: null },
    ]) {
      await screen.unmount();
      await open(status);
      expect(looks()).toEqual({ full: false, checked: false });
    }
  });

  it('says the wait before anything is asked, only while it is on', async () => {
    const wait = 'If you want to turn the filter off, you wait 20 minutes, then confirm.';
    await open();
    expect(screen.getByText(wait)).toBeOnTheScreen();
    await screen.unmount();
    await open({ running: false });
    expect(screen.queryByText(wait)).toBeNull();
    await screen.unmount();
    await open({}, waiting('filter', MS_PER_MINUTE));
    expect(screen.queryByText(wait)).toBeNull();
  });

  it('leads to the settings of Android and to the licenses', async () => {
    await open({ alwaysOn: false, pausedIfUnused: true });
    expect(screen.getByRole('link', { name: 'Always-on VPN, Off' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('link', { name: 'Keep flust from pausing' }));
    expect(mockUnusedApps).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText('Tap the gear next to flust, then turn on Always-on VPN.'),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Licenses for the lists' }));
    await pass(0);
    expect(screen).toHavePathname('/licenses');
  });
});

describe('a request', () => {
  it('counts down in the place of the state, with its cancel button in view', async () => {
    await open({}, waiting('filter', 18 * MS_PER_MINUTE + 42 * MS_PER_SECOND));
    expect(title('The filter stays on')).toBeOnTheScreen();
    expect(screen.queryByText('The filter protects this phone.')).toBeNull();
    expect(screen.getByLabelText('You can confirm in 19 min.')).toBeOnTheScreen();
    expect(drawn()).toMatch(/"18".*" min {2}".*"42"/);
    await pass(38 * MS_PER_SECOND);
    expect(drawn()).toMatch(/"18".*" min {2}".*"04"/);
    expect(screen.getByText('You can confirm in')).toBeOnTheScreen();
    expect(button('Confirm')).toBeNull();

    let host = screen.getByRole('button', { name: 'Cancel the request' }).parent;
    while (host !== null) {
      expect(host.type).not.toBe('RCTScrollView');
      host = host.parent;
    }
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel the request' }));
    await pass(0);
    expect(title('Filter')).toBeOnTheScreen();
    expect(screen.getByText('The filter protects this phone.')).toBeOnTheScreen();
  });

  it('hides from screen readers the numbers that change each second', async () => {
    await open({}, waiting('filter', 5 * MS_PER_MINUTE + 7 * MS_PER_SECOND));
    expect(screen.queryByText(/07/)).toBeNull();
    expect(screen.getByText(/07/, { includeHiddenElements: true })).toBeTruthy();
  });

  it('asks to confirm once the wait is over, and says what happens with no answer', async () => {
    await open({}, waiting('filter', 2 * MS_PER_SECOND));
    await pass(2 * MS_PER_SECOND);
    expect(
      screen.getByLabelText("Confirm within 10 min, or you'll have to start again."),
    ).toBeTruthy();
    expect(screen.getByText('You can confirm for another')).toBeOnTheScreen();
    expect(drawn()).toMatch(/"10".*" min {2}".*"00"/);
    expect(screen.getByText("If you don't confirm, nothing changes.")).toBeOnTheScreen();
    expect(button('Cancel the request')).toBeEnabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirm' }));
    expect(title('Turn the filter off?')).toBeOnTheScreen();
  });

  it('keeps "Cancel" where it was once "Confirm" comes, over it', async () => {
    await open({}, waiting('filter', 2 * MS_PER_SECOND));
    const footer = () => screen.getAllByRole('button').slice(-2);
    const last = () => footer().at(-1);
    expect(last()).toBe(screen.getByRole('button', { name: 'Cancel the request' }));
    await pass(2 * MS_PER_SECOND);
    expect(last()).toBe(screen.getByRole('button', { name: 'Cancel the request' }));
    expect(footer()[0]).toBe(screen.getByRole('button', { name: 'Confirm' }));
  });

  it('cannot be confirmed while something else works', async () => {
    let release: (started: boolean) => void = () => undefined;
    mockPhone.start = () => new Promise((resolve) => (release = resolve));
    await open({ running: false }, { kind: 'filter', leftMs: MS_PER_MINUTE });
    expect(button('Confirm')).toBeEnabled();
    await fireEvent.press(screen.getByText('Turn the filter back on'));
    await pass(0);
    expect(button('Confirm')).toBeDisabled();
    expect(button('Cancel the request')).toBeEnabled();
    await act(async () => release(true));
    expect(button('Confirm')).toBeEnabled();
  });

  it('is told to TalkBack as it starts, and so is the state that changes meanwhile', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    const said = () => announce.mock.calls.splice(0).map(([text]) => text);
    await open();
    said();
    await fireEvent.press(screen.getByRole('switch', { name: 'Filter' }));
    await pass(0);
    expect(said()).toEqual(['You asked to turn the filter off. You can confirm in 20 min.']);
    mockPhone.status = { ...ON, strictPrivateDns: true };
    await pass(2_000);
    expect(said()).toEqual(["The filter isn't working right now."]);
    mockPhone.status = ON;
    await pass(2_000);
    expect(said()).toEqual(['The filter protects this phone.']);
    // The line over the numbers is a live region: it says the rest.
    await pass(MS_PER_MINUTE);
    expect(said()).toEqual([]);
  });

  it('about Strict YouTube names it, and leaves the switch of the filter', async () => {
    await open({}, waiting('youtube', MS_PER_MINUTE));
    expect(title('Strict YouTube stays on')).toBeOnTheScreen();
    expect(screen.getByRole('switch', { name: 'Filter' })).toBeEnabled();
    expect(screen.getByRole('switch', { name: 'Strict YouTube' })).toBeDisabled();
  });

  // The title would say more than flust knows.
  it.each<[string, Partial<VpnFilterStatus>, FilterRequest['kind']]>([
    ['the filter does not protect', { strictPrivateDns: true }, 'filter'],
    ['the filter stopped', { running: false }, 'youtube'],
    ['no resolver answers', { silence: 'no-answer' }, 'filter'],
    ['Strict YouTube cannot be read', { youtubeStrict: null }, 'youtube'],
  ])('never says that something stays on while %s', async (_, status, kind) => {
    await open(status, waiting(kind, MS_PER_MINUTE));
    expect(screen.queryByText(/stays on/)).toBeNull();
    expect(title('Filter')).toBeOnTheScreen();
    // The title does not say what was asked: a line does.
    const about = kind === 'filter' ? 'the filter' : 'Strict YouTube';
    expect(screen.getByText(`You asked to turn ${about} off.`)).toBeOnTheScreen();
    expect(screen.getByLabelText('You can confirm in 1 min.')).toBeOnTheScreen();
    expect(button('Cancel the request')).toBeEnabled();
  });
});

it('gives the room of its flower to large text', async () => {
  await open();
  expect(drawings()).toBe(1);
  await screen.unmount();
  setWindow(320, 711, 2);
  await open();
  expect(drawings()).toBe(0);
});
