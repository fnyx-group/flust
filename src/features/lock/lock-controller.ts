import { shouldRelock, timeAway, type LockSettings } from '@/domain/lock';
import { MS_PER_MINUTE, type Timestamp } from '@/domain/time';
import { readMonotonic } from '@/features/clock/elapsed-clock';
import type { AppActivity } from '@/features/clock/minute-clock';

// 'covered' hides the app as soon as it leaves the foreground, so no frame of content can show
// on return before the decision to ask again is made. It turns into 'locked' or 'unlocked' then.
export type LockStatus = 'unlocked' | 'covered' | 'locked';

export type LockControllerDeps = {
  now(): Timestamp;
  // Only moves forward, whatever is done to the phone's date and time.
  monotonicNow(): number;
  watchActivity(listener: (activity: AppActivity) => void): () => void;
};

// System screens the app opens itself, such as the device passcode or the notification prompt,
// can send it to the background on Android. Time spent there only locks after this long, so the
// app does not ask again right after the person unlocked it.
export const SYSTEM_SCREEN_GRACE_MS = MS_PER_MINUTE;

export type LockController = {
  status(): LockStatus;
  subscribe(listener: () => void): () => void;
  setSettings(settings: LockSettings): void;
  unlock(): void;
  // Runs a task that shows a system screen, such as the authentication prompt. A task that never
  // ends stops counting as one once flust has been back in front for a while.
  withSystemScreen<T>(task: () => Promise<T>): Promise<T>;
  // The same for a file dialog, which must not open over the lock screen, such as when flust locked
  // while the file was made: it then opens nothing and gives 'locked', for the screen to say so.
  withFileDialog<T>(open: () => Promise<T>): Promise<T | 'locked'>;
  // True once flust is open in front, with no absence left to judge, which is at once most of the
  // time. When it locked, only the unlock gives it. False when flust is left first, before or after it
  // locked, and once this has stopped watching, since nothing would answer any more.
  whenOpen(): Promise<boolean>;
  // A task run on each return before deciding, such as reading the device's screen lock again,
  // which may change the settings. The app stays covered meanwhile.
  beforeDeciding(task: (() => Promise<unknown>) | null): void;
  // Starts watching the app going to the background. Returns a function that stops.
  start(): () => void;
};

// `monotonic` is null when the clock could not be read.
type Away = { monotonic: number | null; wall: Timestamp; fromSystemScreen: boolean };
type Absence = { readonly gone: number; readonly fromSystemScreen: boolean };

export function createLockController(
  initial: { settings: LockSettings; locked: boolean },
  deps: LockControllerDeps,
  // Calls back when a system screen can no longer be open. Returns a function that stops waiting.
  whenUnanswered: (callback: () => void) => () => void,
  // Closes the file dialog and the share sheet that would stay usable over the lock screen.
  closeSheets: () => void,
): LockController {
  const listeners = new Set<() => void>();
  let settings = initial.settings;
  let current: LockStatus = initial.locked && settings.enabled ? 'locked' : 'unlocked';
  let away: Away | null = null;
  // The app may leave again before the task that runs on a return has ended. Each absence is still
  // judged on its own: a long one locks even then, and the app opens only in front, once none is
  // left to judge.
  let undecided: Absence[] = [];
  let systemScreens = 0;
  let beforeDeciding: (() => Promise<unknown>) | null = null;
  const waiting = new Set<(open: boolean) => void>();
  let stopped = false;

  function set(next: LockStatus) {
    if (next === current) return;
    current = next;
    for (const listener of listeners) listener();
  }

  // Time away is kept even while the lock is off or paused, since a screen lock added meanwhile
  // turns it back on before the decision.
  function leave() {
    if (systemScreens === 0) answerWaiting(false);
    away = {
      monotonic: readMonotonic(deps),
      wall: deps.now(),
      fromSystemScreen: systemScreens > 0,
    };
    if (settings.enabled && current === 'unlocked' && systemScreens === 0) set('covered');
  }

  // Without a reading at both ends, the wall clock alone would open the app to a date moved back, so
  // the app was away too long. One case keeps the wall clock: a system screen flust opened, with no
  // reading at either end. On a phone whose clock never reads, the passcode prompt itself would
  // otherwise lock the app again after each unlock, for good.
  function timeGone(left: Away): number {
    const monotonic = readMonotonic(deps);
    const wallGap = deps.now() - left.wall;
    if (left.monotonic !== null && monotonic !== null) {
      return timeAway(monotonic - left.monotonic, wallGap);
    }
    const neither = left.monotonic === null && monotonic === null;
    return neither && left.fromSystemScreen && wallGap >= 0 ? wallGap : Infinity;
  }

  function isTooLong({ gone, fromSystemScreen }: Absence): boolean {
    const delay = fromSystemScreen
      ? Math.max(settings.delay, SYSTEM_SCREEN_GRACE_MS)
      : settings.delay;
    return shouldRelock({ ...settings, delay }, gone);
  }

  function comeBack() {
    if (away === null) return;
    const absence = { gone: timeGone(away), fromSystemScreen: away.fromSystemScreen };
    away = null;
    undecided.push(absence);
    // Behind a system screen of flust the content was not covered: it is not shown while the task
    // runs either. A file dialog shows over the cover, and the task may never end: it closes now.
    if (isTooLong(absence)) {
      if (current === 'unlocked') set('covered');
      closeSheets();
    }
    const decide = () => {
      const judged = takeUpTo(absence);
      if (current === 'locked') return;
      if (judged.some(isTooLong)) {
        set('locked');
        closeSheets();
      } else if (away === null && undecided.length === 0) set('unlocked');
      openIfReady();
    };
    openIfReady();
    if (beforeDeciding === null) decide();
    else void beforeDeciding().then(decide, decide);
  }

  // With the lock off nothing is left to judge, even while the screen lock is read again.
  function isOpen(): boolean {
    if (away !== null) return false;
    return !settings.enabled || (current === 'unlocked' && undecided.length === 0);
  }

  function openIfReady() {
    if (isOpen()) answerWaiting(true);
  }

  function answerWaiting(open: boolean) {
    const answers = [...waiting];
    waiting.clear();
    for (const answer of answers) answer(open);
  }

  // The absences a return decides on: its own and the ones before it, whose task may still run, or
  // never end. None when a later return or an unlock has settled it already.
  function takeUpTo(absence: Absence): Absence[] {
    const at = undecided.indexOf(absence);
    if (at === -1) return [];
    return undecided.splice(0, at + 1);
  }

  async function withSystemScreen<T>(task: () => Promise<T>): Promise<T> {
    let counted = true;
    const release = () => {
      if (counted) systemScreens -= 1;
      counted = false;
    };
    systemScreens += 1;
    const stopWaiting = whenUnanswered(release);
    try {
      return await task();
    } finally {
      stopWaiting();
      release();
    }
  }

  return {
    status: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setSettings(next) {
      settings = next;
      if (!next.enabled) set('unlocked');
      openIfReady();
    },
    unlock() {
      undecided = [];
      set('unlocked');
      openIfReady();
    },
    beforeDeciding(task) {
      beforeDeciding = task;
    },
    withSystemScreen,
    // Asked for while flust is still away, such as when the file is ready only then, an absence
    // already too long is as good as locked.
    async withFileDialog(open) {
      const absent =
        away !== null &&
        isTooLong({ gone: timeGone(away), fromSystemScreen: away.fromSystemScreen });
      if (current === 'locked' || absent || undecided.some(isTooLong)) return 'locked';
      return withSystemScreen(open);
    },
    async whenOpen() {
      if (stopped) return false;
      return isOpen() || new Promise((resolve) => waiting.add(resolve));
    },
    start() {
      stopped = false;
      const stop = deps.watchActivity((activity) => {
        if (activity === 'background') leave();
        else comeBack();
      });
      return () => {
        stop();
        stopped = true;
        answerWaiting(false);
      };
    },
  };
}
