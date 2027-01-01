import { router, Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { AccessibilityInfo, Animated, Dimensions, StyleSheet, type ViewStyle } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import type { Journey } from '@/domain/journey';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { RANKS } from '@/domain/ranks';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/domain/time';
import type { UrgeOutcome } from '@/domain/urge';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { CollectionScreen } from '@/features/ranks/collection-screen';
import { JourneyScreen } from '@/features/ranks/journey-screen';
import { RankUnlockedScreen } from '@/features/ranks/rank-unlocked-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StatisticsScreen } from '@/features/statistics/statistics-screen';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { themes } from '@/ui/palettes';
import { ThemeProvider } from '@/ui/theme-context';

import { journeyOf, unwrap } from './arbitraries';
import { createFakeStorage } from './fakes/fake-storage';

// The journey, the collection, the statistics and a new rank, with the ways from one to another.

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/reminders/notifier', () => ({ notifier: {} }));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 1_000 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const NOW = Date.UTC(2026, 11, 18, 12);
const english = createI18n('en');
const lock = { locked: false } as LockApi;
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
// 20 days, a lapse, then 5 days in progress.
const withLapse = journeyOf(NOW - 25 * MS_PER_DAY, [NOW - 5 * MS_PER_DAY]);
let storage: Storage;

const pass = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });

type Phone = { journey?: Journey; width?: number; fontScale?: number };

async function open(url: string, { journey = withLapse, width = 390, fontScale = 1 }: Phone = {}) {
  const window = { width, height: 844, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
  const session: Session = {
    journey,
    draft: EMPTY_DRAFT,
    unlockedRanks: [],
    announcedSeal: 0,
    latestLapse: null,
    checkIns: [],
    lowMoodDismissedDay: null,
    setJourney: jest.fn(),
    setLapses: jest.fn(),
    announceUnlock: () => false,
    announceSeal: () => false,
    setCheckIn: jest.fn(),
    dismissLowMood: jest.fn(),
  };
  function Root() {
    return (
      <I18nextProvider i18n={english}>
        <LockContext value={lock}>
          <StorageContext value={storage}>
            <SessionContext value={session}>
              <ThemeProvider name="light">
                <Stack screenOptions={{ headerShown: false }} />
              </ThemeProvider>
            </SessionContext>
          </StorageContext>
        </LockContext>
      </I18nextProvider>
    );
  }
  await renderRouter(
    {
      _layout: Root,
      index: () => null,
      journey: JourneyScreen,
      ranks: CollectionScreen,
      statistics: StatisticsScreen,
      'rank-unlocked': RankUnlockedScreen,
    },
    { initialUrl: url },
  );
  await pass();
}

async function press(name: string) {
  await fireEvent.press(screen.getByRole('button', { name }));
  await pass();
}

const button = (name: string) => screen.getByRole('button', { name });
const styleOf = (element: ReturnType<typeof button> | null) =>
  StyleSheet.flatten<ViewStyle>(element?.props.style) ?? {};

function scrolls(name: string): boolean {
  let host = button(name).parent;
  while (host !== null && host.type !== 'RCTScrollView') host = host.parent;
  return host !== null;
}

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  storage = unwrap(await openStorage(createFakeStorage().deps));
});
afterEach(() => {
  Dimensions.set(initial);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const after = (days: number) => journeyOf(NOW - days * MS_PER_DAY);
const COLLECTION = `Your ${RANKS.length} ranks`;
const NEW_RANK = '/rank-unlocked?days=60&ranks=white-mage' as const;
const hidden = { includeHiddenElements: true };

describe('the journey', () => {
  it('opens the collection, and the statistics from both its buttons', async () => {
    await open('/journey');
    await press(COLLECTION);
    expect(screen).toHavePathname('/ranks');
    await press('Back');
    expect(screen).toHavePathname('/journey');
    await press('Statistics');
    expect(screen).toHavePathname('/statistics');
    await press('Back');
    await press('Calendar of clean days');
    expect(screen).toHavePathname('/statistics');
  });

  it('shows the last seven days', async () => {
    await open('/journey');
    expect(screen.getByLabelText(/clean days in the last 7$/)).toBeOnTheScreen();
  });

  // The heights of an iPhone of 402 by 874 points, in the order they are laid out in.
  it('shows at once with an emblem that leaves every row its room', async () => {
    await open('/journey');
    const [scroll] = screen.container.queryAll((one) => one.type === 'RCTScrollView');
    if (scroll === undefined) throw new Error('No scroll');
    const content = () => StyleSheet.flatten(scroll.props.contentContainerStyle);
    expect(content()).toMatchObject({ opacity: 0 });
    const measured = [scroll, ...scroll.queryAll((one) => 'onLayout' in one.props)];
    const heights = [729, 48, 42, 81, 52, 233];
    expect(measured).toHaveLength(heights.length);
    for (const [index, height] of heights.entries()) {
      const node = measured[index];
      if (node === undefined) throw new Error('Nothing to lay out');
      await fireEvent(node, 'layout', { nativeEvent: { layout: { height } } });
    }
    expect(content()).not.toHaveProperty('opacity');
    const rank = screen.getByLabelText(/^Great river, /);
    const [emblem] = rank.queryAll((one) => one.type === 'RNSVGSvgView');
    expect(emblem?.props).toMatchObject({ bbWidth: 161, bbHeight: 161 });
    // The rows moved with the emblem, and their edges were rounded to other pixels.
    const rows = measured.at(-1);
    if (rows === undefined) throw new Error('No rows');
    await fireEvent(rows, 'layout', { nativeEvent: { layout: { height: 233.4 } } });
    expect(emblem?.props).toMatchObject({ bbWidth: 161, bbHeight: 161 });
  });

  it('puts the mark of a seal on the emblem, from the first seal on', async () => {
    await open('/journey', { journey: after(800) });
    expect(screen.getAllByTestId('seal-mark', hidden)).toHaveLength(1);
    await screen.unmount();
    await open('/journey', { journey: after(400) });
    expect(screen.queryAllByTestId('seal-mark', hidden)).toHaveLength(0);
  });

  it('hides the bar from screen readers, which hear its numbers', async () => {
    await open('/journey', { journey: after(54) });
    const rank = screen.getByLabelText(/^Shore, 54 of 60 clean days in total/);
    const bar = within(rank).getByTestId('graduated-bar', hidden);
    expect(bar.props).toMatchObject({
      accessible: false,
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
    });
  });
});

describe('the collection', () => {
  it('goes back to the journey when nothing is under it', async () => {
    await open('/ranks');
    await press('Back');
    expect(screen).toHavePathname('/journey');
  });

  it('puts the mark of a seal after Ocean, from the first seal on', async () => {
    await open('/ranks', { journey: after(800) });
    expect(screen.getAllByTestId('seal-mark', hidden)).toHaveLength(1);
    await screen.unmount();
    await open('/ranks', { journey: after(400) });
    expect(screen.queryAllByTestId('seal-mark', hidden)).toHaveLength(0);
  });

  it('has the twelve ranks in order, each with its state and its days', async () => {
    await open('/ranks', { journey: after(54) });
    const cells = screen.getAllByLabelText(
      /^(Locked rank|\w[\w ]*, (unlocked|current rank|next rank, locked)), \d+ days?$/,
    );
    expect(cells).toHaveLength(12);
    expect(cells[0]).toHaveProp('accessibilityLabel', 'Source, unlocked, 1 day');
    expect(cells[5]).toHaveProp('accessibilityLabel', 'Shore, current rank, 45 days');
    expect(cells[11]).toHaveProp('accessibilityLabel', 'Locked rank, 365 days');
  });
});

describe('the figures of the statistics', () => {
  it('are the streak in progress and the total', async () => {
    await open('/statistics');
    expect(screen.getByLabelText('Current, 5 days')).toBeOnTheScreen();
    expect(screen.getByLabelText('Total, 25 days')).toBeOnTheScreen();
  });

  it.each([
    [1, 'row'],
    [2, 'column'],
  ])('at a text scale of %s, are in a %s', async (fontScale, direction) => {
    await open('/statistics', { fontScale });
    const figures = screen.getByLabelText('Total, 25 days').parent;
    expect(styleOf(figures).flexDirection).toBe(direction);
  });
});

describe('the urges of the statistics', () => {
  const ONE_IN_20_MINUTES = 'Within any 20 minutes, flust counts only one urge.';
  const visit = async (startedAt: number, outcome: UrgeOutcome) => {
    const id = unwrap(await storage.urges.start(startedAt));
    unwrap(await storage.urges.finish(id, startedAt + MS_PER_MINUTE, outcome));
  };

  it('count the ones held, and nothing else', async () => {
    await visit(NOW - MS_PER_DAY, 'held');
    await visit(NOW - 2 * MS_PER_DAY, 'closed');
    await visit(NOW - 3 * MS_PER_DAY, 'lapse');
    await open('/statistics');
    expect(screen.getByText(/^You held on once/)).toBeOnTheScreen();
  });

  // The time runs from the last one counted: the third comes 15 minutes after the second, and counts.
  it('say that 20 minutes hold one urge at most, under the count', async () => {
    for (const minutes of [0, 15, 30]) {
      await visit(NOW - MS_PER_DAY + minutes * MS_PER_MINUTE, 'held');
    }
    await open('/statistics');
    expect(screen.getByText(/^You held on 2 times/)).toBeOnTheScreen();
    expect(screen.getByText(ONE_IN_20_MINUTES)).toBeOnTheScreen();
  });

  it('say how they are counted before the first one', async () => {
    await visit(NOW - MS_PER_DAY, 'closed');
    await open('/statistics');
    expect(
      screen.getByText('When you tap "I held on" during an urge, it\'s kept here.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(ONE_IN_20_MINUTES)).toBeNull();
  });
});

describe('a new rank', () => {
  it.each(['Continue', 'Close'])('closes from %s', async (name) => {
    await open('/journey');
    await act(async () => router.push(NEW_RANK));
    await pass();
    expect(screen).toHavePathname('/rank-unlocked');
    await press(name);
    expect(screen).toHavePathname('/journey');
  });

  it('is announced, and gives each of its texts to screen readers', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    announce.mockClear();
    await open('/rank-unlocked?days=60&ranks=sorcerer,white-mage');
    expect(announce.mock.calls).toEqual([['New rank, Foam', { queue: true }]]);
    for (const text of ['New rank', 'Foam', '60 clean days', 'Also unlocked, Shore']) {
      // The view around the text, which is there while the text is still transparent.
      const views = screen.getAllByLabelText(text).filter(({ type }) => type === 'View');
      expect(views).toHaveLength(1);
    }
  });

  it('has a button in the color of its circle', async () => {
    await open(NEW_RANK);
    expect(styleOf(button('Continue')).backgroundColor).toBe(themes.light.circleColors[3]);
  });

  it('keeps its buttons in place with large text on a small screen', async () => {
    await open(NEW_RANK, { width: 320, fontScale: 2 });
    for (const name of ['Close', 'Continue', 'See your ranks']) expect(scrolls(name)).toBe(false);
  });

  it('has buttons that show and work from the first frame', async () => {
    const start = jest.fn();
    const animation = { start, stop: jest.fn(), reset: jest.fn() };
    jest.spyOn(Animated, 'timing').mockReturnValue(animation);
    await open('/journey');
    await act(async () => router.push(NEW_RANK));
    await pass();
    expect(start).toHaveBeenCalled();
    for (const name of ['Close', 'Continue', 'See your ranks']) {
      let host: ReturnType<typeof button> | null = button(name);
      while (host !== null) {
        expect(styleOf(host).opacity ?? 1).toBe(1);
        host = host.parent;
      }
    }
    await press('Continue');
    expect(screen).toHavePathname('/journey');
  });

  it('leads to the collection', async () => {
    await open(NEW_RANK);
    await press('See your ranks');
    expect(screen).toHavePathname('/ranks');
  });
});
