import { act, renderRouter, screen } from 'expo-router/testing-library';
import { Dimensions } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import type { CheckIn } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { MS_PER_DAY } from '@/domain/time';
import { heightOverActions } from '@/features/home/home-fit';
import { HomeScreen } from '@/features/home/home-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { supportedLanguages, type Language } from '@/lib/i18n/language';
import { sizes, spacing } from '@/ui/theme';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { bottomOf } from '@test/heights';

// What can matter most to someone who is not well must be in view on every phone, without a scroll.

const mockStatus = { available: false } as const;
const mockFilter = { status: () => mockStatus, check: () => undefined };
jest.mock('@/features/filter/use-app-filter', () => ({ useAppFilter: () => mockFilter }));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const NOW = Date.UTC(2026, 11, 22, 12);
const TODAY = localDayNumber(NOW, () => 0);
const lock = { locked: false, security: { kind: 'none' } } as LockApi;
const low = [0, 1, 2].map((back): CheckIn => {
  const at = NOW - back * MS_PER_DAY;
  return {
    day: TODAY - back,
    recordedAt: at,
    updatedAt: at,
    mood: 1,
    urge: 'none',
    context: [],
    note: null,
  };
});
let storage: Storage;

const session: Session = {
  journey: journeyOf(NOW - 5 * MS_PER_DAY),
  draft: EMPTY_DRAFT,
  unlockedRanks: [],
  announcedSeal: 0,
  latestLapse: null,
  checkIns: low,
  lowMoodDismissedDay: null,
  setJourney: () => undefined,
  setLapses: () => undefined,
  announceUnlock: () => false,
  announceSeal: () => false,
  setCheckIn: () => undefined,
  dismissLowMood: () => undefined,
};

type Phone = { width: number; height: number; fontScale: number };

async function openHome(language: Language, { width, height, fontScale }: Phone) {
  const window = { width, height, fontScale, scale: 2 };
  Dimensions.set({ window, screen: window });
  await renderRouter(
    { index: HomeScreen },
    {
      wrapper: ({ children }) => (
        <I18nextProvider i18n={createI18n(language)}>
          <LockContext value={lock}>
            <StorageContext value={storage}>
              <SessionContext value={session}>{children}</SessionContext>
            </StorageContext>
          </LockContext>
        </I18nextProvider>
      ),
    },
  );
  await act(async () => jest.advanceTimersByTimeAsync(0));
}

const button = (name: string) => screen.getByRole('button', { name, includeHiddenElements: true });

// Where the button to the help numbers ends, and then the card, from the top of what scrolls.
function ends({ width, fontScale }: Phone, language: Language) {
  const t = createI18n(language).t;
  const help = button(t('home.lowMood.help'));
  let content = help;
  while (content.parent !== null && content.parent.type !== 'RCTScrollView') {
    content = content.parent;
  }
  const emergency = screen.getByText(t('home.lowMood.emergency'), { includeHiddenElements: true });
  if (emergency.parent === null) throw new Error('The card is not there.');
  const to = (wanted: typeof help) => bottomOf(wanted, content, width, fontScale);
  return { help: to(help), card: to(emergency.parent) };
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => jest.useRealTimers());

describe.each(supportedLanguages)('the low mood card in %s', (language) => {
  // The bar at the bottom of the system: none, the gestures of Android, those of an iPhone.
  it.each([
    [375, 667, 0],
    [360, 780, 24],
    [390, 844, 34],
    [393, 852, 34],
  ])('is whole over the buttons on %s by %s', async (width, height, inset) => {
    const phone = { width, height, fontScale: 1 };
    await openHome(language, phone);
    const tabBar = 49 + inset;
    const body = height - spacing.screenTop - sizes.homeHeader - tabBar - spacing.screen;
    const pinned = { urge: sizes.button, lapse: sizes.textButton };
    const { card } = ends(phone, language);
    expect(card).toBeGreaterThan(100);
    expect(card).toBeLessThanOrEqual(heightOverActions(body, pinned, height));
  });

  // With the three buttons of the system, and the tag of the filter under the name flust.
  it('has its button over the others at 2.0 on 320 by 711', async () => {
    const phone = { width: 320, height: 711, fontScale: 2 };
    await openHome(language, phone);
    const header = 52 + spacing.m + 42;
    const body = phone.height - spacing.screenTop - header - (49 + 48) - spacing.screen;
    const pinned = { urge: 66, lapse: 57 };
    const { help } = ends(phone, language);
    expect(help).toBeGreaterThan(50);
    expect(help).toBeLessThanOrEqual(heightOverActions(body, pinned, phone.height));
  });
});
