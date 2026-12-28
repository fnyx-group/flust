import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterView, isFilterRunning, type AppFilterStatus } from '@/domain/filter-state';
import { watchFilterStatus } from '@/features/filter/filter-changes';
import { filterFailures } from '@/features/filter/filter-failures';
import { enableProblemText } from '@/features/filter/labels';
import { useAnnounceChange } from '@/features/filter/use-announce-change';
import { useAppFilter } from '@/features/filter/use-app-filter';
import { useLastFailure } from '@/features/filter/use-last-failure';
import { useLock } from '@/features/lock/lock-context';
import { useStorage } from '@/features/storage/storage-context';

// Far longer than the sheet's fade.
const SHEET_GONE_MS = 1500;

// Turning the filter on, with what it does shown first: on Android, Google Play's disclosure
// whenever the VPN dialog will follow (docs/decisions/0042-filter-onboarding-and-disclosure.md),
// and on iOS the notice about private browsing, every time
// (docs/decisions/0057-ios-content-filter.md).
export function useEnableFilter(status: AppFilterStatus, onChange: () => void) {
  const { t } = useTranslation();
  const filter = useAppFilter();
  const lastFailure = filterFailures(useStorage().filter).enabling;
  const lock = useLock();
  const [disclosing, setDisclosing] = useState(false);
  const [busy, setBusy] = useState(false);
  // Also of a request that this screen did not make, or made before it was left.
  const progress = useSyncExternalStore(watchFilterStatus, filter.progress);
  const awaitingAnswer = progress === 'waiting';
  // Also of a try whose screen was left before it failed. Nothing to say of a filter that is on.
  const isOn = isFilterRunning(filterView(status));
  const notice = useLastFailure(
    lastFailure,
    (failure) => (isOn ? null : failure),
    (problem) => enableProblemText(t, problem),
  );
  // State updates land one render later, so a second tap in the same frame still sees busy false.
  const running = useRef(false);
  const mounted = useRef(false);
  // Accepted in the sheet, which has to be gone before the system's dialog can show on iOS.
  const waiting = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (waiting.current !== null) clearTimeout(waiting.current);
    };
  }, []);

  useAnnounceChange(
    awaitingAnswer ? 'asked' : 'none',
    awaitingAnswer ? t('filter.screenTime.asked') : '',
  );

  function stopWaiting(): boolean {
    if (waiting.current === null) return false;
    clearTimeout(waiting.current);
    waiting.current = null;
    return true;
  }

  async function run(youtubeStrict: boolean | null, disclosed: boolean) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const turn = lastFailure.begin();
    const outcome = await filter.enable({
      youtubeStrict,
      disclosed,
      systemScreen: (task) => lock.withSystemScreen(task),
    });
    running.current = false;
    setBusy(false);
    onChange();
    // The state of the filter, which every screen shows, already says that it is not known.
    if (outcome === 'started' || outcome === 'canceled' || outcome === 'unknown') return;
    if (outcome === 'needs-disclosure') setDisclosing(true);
    else lastFailure.end(turn, outcome);
  }

  async function finishTurningOff() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const turn = lastFailure.begin();
    const problem = await filter.finishTurningOff((task) => lock.withSystemScreen(task));
    running.current = false;
    setBusy(false);
    if (problem !== null) lastFailure.end(turn, problem);
  }

  // "Not now": nothing is left to say either, even of a failure just shown.
  function withdraw(): boolean {
    const withdrawn = filter.withdraw();
    if (withdrawn) lastFailure.begin();
    return withdrawn;
  }

  // Nothing was asked: the screen says so, and the person can try again.
  function giveUpOnSheet() {
    waiting.current = null;
    if (!mounted.current) return;
    setBusy(false);
    lastFailure.end(lastFailure.begin(), 'unavailable');
  }

  return {
    busy: busy || progress !== 'idle',
    // The access to Screen Time is being asked for, on iOS.
    underWay: progress !== 'idle',
    // It was asked for a moment ago, with no answer yet.
    awaitingAnswer,
    notice,
    disclosing,
    enable: (youtubeStrict: boolean | null) => run(youtubeStrict, false),
    // From a screen that shows the disclosure itself.
    accept: (youtubeStrict: boolean | null) => run(youtubeStrict, true),
    acceptInSheet: (youtubeStrict: boolean | null) => {
      setDisclosing(false);
      if (Platform.OS !== 'ios') return run(youtubeStrict, true);
      stopWaiting();
      setBusy(true);
      waiting.current = setTimeout(giveUpOnSheet, SHEET_GONE_MS);
      return Promise.resolve();
    },
    // The iPhone has no Strict YouTube to keep.
    sheetGone: () => {
      if (stopWaiting() && mounted.current) void run(false, true);
    },
    // For a filter that flust cannot confirm it turned off. It is never turned on.
    finishTurningOff,
    decline: () => setDisclosing(false),
    withdraw,
  };
}
