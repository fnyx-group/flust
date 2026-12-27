import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import type { LapseRecord } from '@/domain/lapse';
import type { RankId } from '@/domain/ranks';
import { streakStart } from '@/domain/streak';
import { ClockContext } from '@/features/clock/clock-context';
import { createMinuteClock } from '@/features/clock/minute-clock';
import { nativeClockDeps } from '@/features/clock/native-clock';
import { CheckInLine } from '@/features/home/check-in-line';
import { FilterChip } from '@/features/home/filter-chip';
import {
  availableBeforeLapse,
  fitHome,
  homeSpacing,
  homeWaveHeight,
  pinsAllActions,
  type HomeFit,
  type HomeFitInput,
} from '@/features/home/home-fit';
import { HomeWave } from '@/features/home/home-wave';
import { UndoLine } from '@/features/home/lapse-lines';
import { LowMoodCard } from '@/features/home/low-mood-card';
import { measuring } from '@/features/home/measuring';
import { QuotePlace } from '@/features/home/quote-place';
import { RankLine } from '@/features/home/rank-line';
import { StreakCounter } from '@/features/home/streak-counter';
import { TodayLine } from '@/features/home/today-line';
import { useRouter } from '@/features/navigation/use-router';
import { useRankUnlockTrigger } from '@/features/ranks/use-rank-unlock-trigger';
import { useSession } from '@/features/session/session-context';
import { BrandHeader } from '@/ui/brand/brand-header';
import { Button } from '@/ui/button';
import { UrgeIcon } from '@/ui/icons';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { sizes, spacing } from '@/ui/theme';

export function HomeScreen() {
  const { journey, unlockedRanks, announcedSeal, latestLapse } = useSession();
  // The tabs are only reachable once a journey exists.
  if (journey === null) return null;
  return (
    <Home
      journey={journey}
      unlockedRanks={unlockedRanks}
      announcedSeal={announcedSeal}
      latestLapse={latestLapse}
    />
  );
}

type HomeProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
  latestLapse: LapseRecord | null;
};

// This component never reads the clock: only the date, the counter, the wave, the rank row, the
// quote, the check-in row and the low mood card subscribe to it, so a tick re-renders them and
// nothing else. A lapse moves the streak start, which the clock's ticks are aligned to, so it
// gets a new clock.
function Home({ journey, unlockedRanks, announcedSeal, latestLapse }: HomeProps) {
  const router = useRouter();
  const { t } = useTranslation();
  const anchor = streakStart(journey);
  const clock = useMemo(() => createMinuteClock(anchor, nativeClockDeps), [anchor]);
  const { width, height: windowHeight, fontScale } = useWindowDimensions();
  const waveMax = homeWaveHeight(width);
  const [measured, setMeasured] = useState<Measured>({});
  const record = useCallback((part: MeasuredPart, height: number) => {
    setMeasured((previous) =>
      previous[part] === height ? previous : { ...previous, [part]: height },
    );
  }, []);
  const measure = (part: MeasuredPart) => (event: LayoutChangeEvent) =>
    record(part, event.nativeEvent.layout.height);
  // Stable, since the undo line reports its height from an effect.
  const measureUndo = useCallback((height: number) => record('undo', height), [record]);
  const fit = fitOf(measured, { fontScale, windowHeight, waveMax });
  const pinsAll = pinsAllOf(measured, windowHeight);
  const contentMeasuring = measuring(fit === null);
  const actionsMeasuring = measuring(pinsAll === null);
  const lapse = (
    <>
      <View onLayout={measure('lapse')}>
        <Button
          variant="plain"
          label={t('home.lapse.link')}
          onPress={() => router.push('/lapse')}
        />
      </View>
      <UndoLine journey={journey} latestLapse={latestLapse} onHeight={measureUndo} />
    </>
  );
  return (
    <Screen>
      <ClockContext value={clock}>
        <RankUnlockTrigger
          journey={journey}
          unlockedRanks={unlockedRanks}
          announcedSeal={announcedSeal}
          latestLapse={latestLapse}
        />
        <View style={styles.header}>
          <BrandHeader />
          <FilterChip />
        </View>
        <View style={styles.body} onLayout={measure('body')}>
          <ScrollView
            {...contentMeasuring}
            style={styles.scroll}
            contentContainerStyle={[styles.content, contentMeasuring.style]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.middle}>
              <View style={styles.counter} onLayout={measure('counter')}>
                <TodayLine />
                <StreakCounter journey={journey} />
              </View>
              <HomeWave
                journey={journey}
                unlockedRanks={unlockedRanks}
                height={fit?.wave ?? waveMax}
              />
              <QuotePlace
                shown={fit?.quote ?? true}
                start={journey.start}
                latestLapse={latestLapse}
                onQuoteLayout={measure('quote')}
              />
            </View>
            <View onLayout={measure('rows')}>
              <RowGroup>
                <RankLine
                  journey={journey}
                  unlockedRanks={unlockedRanks}
                  announcedSeal={announcedSeal}
                />
                <CheckInLine />
              </RowGroup>
            </View>
            <View onLayout={measure('notices')}>
              <LowMoodCard />
            </View>
            {pinsAll === false && <View style={styles.scrolledActions}>{lapse}</View>}
          </ScrollView>
          <View {...actionsMeasuring} style={[styles.actions, actionsMeasuring.style]}>
            <View onLayout={measure('urge')}>
              <Button
                icon={UrgeIcon}
                label={t('home.urgeButton')}
                onPress={() => router.push('/emergency')}
              />
            </View>
            {pinsAll !== false && lapse}
          </View>
        </View>
      </ClockContext>
    </Screen>
  );
}

type MeasuredPart = 'body' | 'counter' | 'quote' | 'rows' | 'notices' | 'urge' | 'lapse' | 'undo';

type Measured = Partial<Record<MeasuredPart, number>>;

type FitOptions = Pick<HomeFitInput, 'fontScale' | 'waveMax'> & { readonly windowHeight: number };

// null until every part has been measured once.
function fitOf(measured: Measured, { windowHeight, ...options }: FitOptions): HomeFit | null {
  const { body, counter, quote, rows, notices, urge, lapse, undo = 0 } = measured;
  if (
    body === undefined ||
    counter === undefined ||
    quote === undefined ||
    rows === undefined ||
    notices === undefined ||
    urge === undefined ||
    lapse === undefined
  ) {
    return null;
  }
  return fitHome({
    ...options,
    available: availableBeforeLapse(body, { urge, lapse, undo }, windowHeight),
    heights: { counter, quote, rows, notices },
  });
}

// null until the pinned block has been measured once. Its parts keep their height wherever they
// are laid out, so moving them never changes the result. The undo line reports its height only
// while it shows.
function pinsAllOf(measured: Measured, windowHeight: number): boolean | null {
  const { urge, lapse, undo = 0 } = measured;
  if (urge === undefined || lapse === undefined) return null;
  return pinsAllActions({ urge, lapse, undo }, windowHeight);
}

const styles = StyleSheet.create({
  // The same row as the screen titles of the other tabs. The filter chip goes under the
  // brand when both no longer fit side by side.
  header: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.m,
  },
  body: {
    flex: 1,
  },
  // Over the padding of the screen, so that the wave reaches both edges.
  scroll: {
    flex: 1,
    marginHorizontal: -spacing.screen,
  },
  // flexGrow lets the middle take the free height when everything fits. The content scrolls above
  // the buttons only when fitHome cannot make it fit, with large text or in the hours after a lapse.
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.screen,
  },
  // The counter, the wave and the quote are one block: the free space goes above and below it,
  // never between its parts. The padding is the least space left around it.
  middle: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: homeSpacing.middleGap,
    paddingVertical: homeSpacing.middlePadding,
  },
  counter: {
    gap: spacing.xxs,
  },
  // Outside the scroll view, so the urge button is always on screen, whatever the text and
  // display size. The lapse link and the undo line stay with it while the block
  // takes at most PINNED_MAX_SHARE of the window. Both blocks stay unseen for their first layout,
  // until their parts are measured, so a too tall first layout does not flash.
  actions: {
    gap: homeSpacing.actionsGap,
    paddingTop: homeSpacing.actionsPadding,
  },
  // Under the low mood card, which fitHome makes room for: they scroll into view, like the rest of the
  // content at the sizes where they leave the pinned block.
  scrolledActions: {
    gap: homeSpacing.actionsGap,
    paddingTop: homeSpacing.actionsPadding,
  },
});

// A component of its own, so that the clock ticks it subscribes to re-render nothing else.
function RankUnlockTrigger({ journey, unlockedRanks, announcedSeal, latestLapse }: HomeProps) {
  useRankUnlockTrigger(journey, unlockedRanks, announcedSeal, latestLapse);
  return null;
}
