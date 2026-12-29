import { act, renderHook, renderRouter, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { I18nextProvider } from 'react-i18next';

import { openStorage } from '@/data/open-storage';
import type { AppFilterStatus, FilterSilence } from '@/domain/filter-state';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { HomeScreen } from '@/features/home/home-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { SettingsScreen } from '@/features/settings/settings-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { useTheme } from '@/ui/theme-context';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

// The two ways to the filter screen: the row of the settings and the chip of home.

const mockFilter: { status: AppFilterStatus } = { status: { available: false } };
jest.mock('@/features/filter/use-app-filter', () => ({
  useAppFilter: () => ({ status: () => mockFilter.status, check: () => undefined }),
}));
jest.mock('@/features/reminders/notifier', () => ({
  notifier: { getPermission: async () => ({ granted: false, canAskAgain: false }) },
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
const NOW = Date.UTC(2026, 11, 22, 12);
const session: Session = {
  journey: journeyOf(NOW - 5 * 86_400_000),
  draft: EMPTY_DRAFT,
  unlockedRanks: [],
  announcedSeal: 0,
  latestLapse: null,
  checkIns: [],
  lowMoodDismissedDay: null,
  setJourney: () => undefined,
  setLapses: () => undefined,
  announceUnlock: () => false,
  announceSeal: () => false,
  setCheckIn: () => undefined,
  dismissLowMood: () => undefined,
};

async function open(where: 'home' | 'settings', status: AppFilterStatus) {
  mockFilter.status = status;
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <SessionContext value={session}>{children}</SessionContext>
        </StorageContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(
    { home: HomeScreen, settings: SettingsScreen },
    { initialUrl: `/${where}`, wrapper },
  );
  await act(async () => jest.advanceTimersByTimeAsync(0));
}

beforeEach(() => jest.useFakeTimers({ now: NOW }));
afterEach(() => jest.useRealTimers());

const iphone = (screenTime: Extract<AppFilterStatus, { screenTime: unknown }>['screenTime']) =>
  ({ available: true, screenTime }) as const;

const android = (silence: FilterSilence | null, lockdown = false) =>
  ({
    available: true,
    consent: true,
    running: true,
    enabled: true,
    youtubeStrict: false,
    stopReason: null,
    strictPrivateDns: false,
    otherVpn: false,
    silence,
    alwaysOn: null,
    lockdown,
    pausedIfUnused: null,
  }) as const;

const CHIPS = /^(Filter (active|inactive|gets no answer)|Check the filter|Fix the filter)$/;

const CASES = [
  ['checking', iphone({ state: 'checking' }), null, null],
  ['unknown', iphone({ state: 'unknown' }), null, null],
  ['off', iphone({ state: 'off' }), 'Off', null],
  ['on', iphone({ state: 'on' }), 'On', 'Filter active'],
  ['inactive', iphone({ state: 'inactive', reason: 'removed' }), 'Inactive', 'Filter inactive'],
  [
    'unconfirmed',
    iphone({ state: 'unconfirmed', held: true }),
    'Needs checking',
    'Check the filter',
  ],
  ['not confirmed as off', iphone({ state: 'unconfirmed-off' }), 'Needs checking', null],
  ['without an answer', android('no-answer'), 'No answer', 'Filter gets no answer'],
  ['without a network', android('offline'), 'No network', null],
  ['cutting the internet', android(null, true), 'Needs fixing', 'Fix the filter'],
] as const;

it.each(CASES)(
  'gives the filter that is %s its value in the settings',
  async (_, status, value) => {
    await open('settings', status);
    const row = screen.getByRole('button', { name: /^Filter/ });
    expect(row).toHaveTextContent(value === null ? 'Filter' : `Filter${value}`);
  },
);

it('has no row in the settings where there is no filter', async () => {
  await open('settings', { available: false });
  expect(screen.getByText('Reminders')).toBeOnTheScreen();
  expect(screen.queryByText('Filter')).toBeNull();
});

it.each([...CASES, ['unavailable', { available: false }, null, null] as const])(
  'shows the chip on home only for what flust knows of a wanted filter: %s',
  async (_, status, _value, chip) => {
    await open('home', status);
    const shown = screen.queryAllByText(CHIPS);
    expect(shown).toHaveLength(chip === null ? 0 : 1);
    if (chip !== null) expect(shown[0]).toHaveTextContent(chip);
  },
);

// It said that the filter was active on a network where no site opened.
it('says on home that the resolvers answer again, without leaving it', async () => {
  await open('home', android('no-answer'));
  expect(screen.getByText('Filter gets no answer')).toBeOnTheScreen();
  mockFilter.status = android(null);
  await act(async () => jest.advanceTimersByTimeAsync(5_000));
  expect(screen.getByText('Filter active')).toBeOnTheScreen();
});

// A filter that does not protect must not look like one that does.
it.each([
  ['on', 'surface', 'text'],
  ['inactive', 'cautionSurface', 'onCautionSurface'],
  ['unconfirmed', 'cautionSurface', 'onCautionSurface'],
  ['without an answer', 'cautionSurface', 'onCautionSurface'],
] as const)('draws the chip of a filter that is %s on the %s color', async (name, ground, ink) => {
  const { colors } = (await renderHook(useTheme)).result.current;
  const status = CASES.find(([state]) => state === name)?.[1];
  if (status === undefined) throw new Error('No such state');
  await open('home', status);
  const label = screen.getByText(CHIPS);
  expect(label).toHaveStyle({ color: colors[ink] });
  expect(label.parent).toHaveStyle({ backgroundColor: colors[ground] });
});
