import * as fc from 'fast-check';

import {
  elapseRequest,
  FILTER_CONFIRM_MS,
  FILTER_WAIT_MS,
  requestPhase,
  requestWeakening,
  resumeRequest,
  timeSinceSaved,
  type ClockReading,
  type FilterRequest,
  type FilterRequestPhase,
} from '@/domain/filter-request';
import { MS_PER_DAY, MS_PER_MINUTE } from '@/domain/time';

const FULL = FILTER_WAIT_MS + FILTER_CONFIRM_MS;

const SAVED: ClockReading = {
  wall: Date.UTC(2026, 10, 19, 21),
  elapsed: 50 * MS_PER_MINUTE,
  boot: 7,
};

describe('a request to weaken the filter', () => {
  it('waits 20 minutes, then asks for 10 minutes, then expires', () => {
    const request = requestWeakening('filter');

    expect(requestPhase(request)).toEqual({ phase: 'waiting', waitMs: FILTER_WAIT_MS });
    expect(requestPhase(elapseRequest(request, FILTER_WAIT_MS - 1))).toEqual({
      phase: 'waiting',
      waitMs: 1,
    });
    expect(requestPhase(elapseRequest(request, FILTER_WAIT_MS))).toEqual({
      phase: 'confirm',
      confirmMs: FILTER_CONFIRM_MS,
    });
    expect(requestPhase(elapseRequest(request, FILTER_WAIT_MS + FILTER_CONFIRM_MS))).toEqual({
      phase: 'expired',
    });
  });

  it('keeps what it is about', () => {
    expect(requestWeakening('youtube').kind).toBe('youtube');
  });

  it('never goes back in time', () => {
    const request = requestWeakening('filter');

    expect(elapseRequest(request, -MS_PER_MINUTE)).toEqual(request);
    expect(elapseRequest(request, 3 * FILTER_WAIT_MS).leftMs).toBe(0);
  });
});

// With a boot count, one time serves the wait and the window.
function passed(saved: ClockReading, now: ClockReading): number {
  const { least, most } = timeSinceSaved(saved, now);
  expect(most).toBe(least);
  return least;
}

describe('the time since a request was saved, with a boot count', () => {
  it('follows the elapsed clock within the same boot, whatever the date says', () => {
    const now = {
      wall: SAVED.wall - 60 * MS_PER_MINUTE,
      elapsed: SAVED.elapsed + 3 * MS_PER_MINUTE,
      boot: 7,
    };

    expect(passed(SAVED, now)).toBe(3 * MS_PER_MINUTE);
    expect(passed(SAVED, { ...now, wall: SAVED.wall + 600 * MS_PER_MINUTE })).toBe(
      3 * MS_PER_MINUTE,
    );
  });

  it('counts only the time since boot after a reboot, even with the clock moved forward', () => {
    const now = { wall: SAVED.wall + 600 * MS_PER_MINUTE, elapsed: 2 * MS_PER_MINUTE, boot: 8 };

    expect(passed(SAVED, now)).toBe(2 * MS_PER_MINUTE);
  });

  // A userspace reboot restarts Android and counts a new boot, but the kernel keeps its clock.
  it('counts only the wall time after a reboot that kept the elapsed clock running', () => {
    const now = {
      wall: SAVED.wall + 3 * MS_PER_MINUTE,
      elapsed: SAVED.elapsed + 3 * MS_PER_MINUTE,
      boot: 8,
    };

    expect(passed(SAVED, now)).toBe(3 * MS_PER_MINUTE);
    expect(passed(SAVED, { ...now, elapsed: 3 * 24 * 60 * MS_PER_MINUTE })).toBe(3 * MS_PER_MINUTE);
  });

  it('credits nothing after a reboot with the clock set back', () => {
    const now = { wall: SAVED.wall - 60 * MS_PER_MINUTE, elapsed: 2 * MS_PER_MINUTE, boot: 8 };

    expect(passed(SAVED, now)).toBe(0);
  });

  it('resumes a request with that time taken off, and a clock set back gives nothing', () => {
    const saved = { request: requestWeakening('youtube'), at: SAVED };
    const rebooted = { elapsed: 5 * MS_PER_MINUTE, boot: 8 };

    expect(resumeRequest(saved, { ...rebooted, wall: SAVED.wall + 6 * MS_PER_MINUTE })).toEqual({
      kind: 'youtube',
      leftMs: FULL - 5 * MS_PER_MINUTE,
    });
    expect(resumeRequest(saved, { ...rebooted, wall: SAVED.wall - MS_PER_MINUTE })).toEqual(
      saved.request,
    );
  });
});

// Minutes since the save: on the date, and on the elapsed clock, which `SAVED` leaves at 50.
function without(wallMinutes: number, elapsedMinutes: number): ClockReading {
  return {
    wall: SAVED.wall + wallMinutes * MS_PER_MINUTE,
    elapsed: elapsedMinutes * MS_PER_MINUTE,
    boot: null,
  };
}

function resumed(leftMinutes: number, now: ClockReading): FilterRequestPhase {
  const request: FilterRequest = { kind: 'filter', leftMs: leftMinutes * MS_PER_MINUTE };
  return requestPhase(resumeRequest({ request, at: { ...SAVED, boot: null } }, now));
}

const waiting = (minutes: number) => ({ phase: 'waiting', waitMs: minutes * MS_PER_MINUTE });
const confirm = (minutes: number) => ({ phase: 'confirm', confirmMs: minutes * MS_PER_MINUTE });
const EXPIRED = { phase: 'expired' };

describe('a request resumed without a boot count, as on iOS', () => {
  it('follows the elapsed clock when the phone did not reboot, asleep or not', () => {
    expect(resumed(30, without(5, 55))).toEqual(waiting(15));
    expect(resumed(30, without(20, 70))).toEqual(confirm(10));
    expect(resumed(30, without(30, 80))).toEqual(EXPIRED);
  });

  it('is not shortened by a date moved forward', () => {
    expect(resumed(30, without(5 + 22, 55))).toEqual(waiting(15));
  });

  // The date could hide a reboot, so the request ends rather than staying open too long.
  it('ends when the date moved forward past its end', () => {
    expect(resumed(30, without(600, 55))).toEqual(EXPIRED);
  });

  it('is not moved by a date set back', () => {
    expect(resumed(30, without(-600, 55))).toEqual(waiting(15));
    expect(resumed(10, without(-600, 55))).toEqual(confirm(5));
  });

  it('counts the time since boot after a reboot, whatever the date says', () => {
    expect(resumed(30, without(8, 5))).toEqual(waiting(15));
    expect(resumed(30, without(600, 5))).toEqual(waiting(15));
    expect(resumed(30, without(-600, 5))).toEqual(waiting(15));
  });

  // Up for 25 minutes since a reboot, against 10 at the save: only 15 are certain.
  it('never opens early when the phone has been up longer than at the save', () => {
    const at = { ...SAVED, elapsed: 10 * MS_PER_MINUTE, boot: null };
    const request = requestWeakening('filter');

    expect(requestPhase(resumeRequest({ request, at }, without(25, 25)))).toEqual(waiting(5));
    expect(resumed(30, without(60, 55))).toEqual(EXPIRED);
  });

  // The 5 certain minutes alone would leave it open to confirmation long after its end.
  it('closes a window that ended while the phone was up again', () => {
    expect(resumed(10, without(60, 55))).toEqual(EXPIRED);
    expect(resumed(10, without(3 * 24 * 60, 3 * 24 * 60 - 1))).toEqual(EXPIRED);
  });

  it('runs the window on the longer time once the wait is certainly over', () => {
    const at = { ...SAVED, elapsed: 2 * MS_PER_MINUTE, boot: null };
    const request: FilterRequest = { kind: 'filter', leftMs: 10 * MS_PER_MINUTE };

    expect(requestPhase(resumeRequest({ request, at }, without(7, 6)))).toEqual(confirm(4));
  });

  it('counts the same way when only one of the readings has a boot count', () => {
    const now = without(600, 5);

    expect(timeSinceSaved(SAVED, now)).toEqual(timeSinceSaved({ ...SAVED, boot: null }, now));
    expect(timeSinceSaved({ ...SAVED, boot: null }, { ...now, boot: 8 })).toEqual(
      timeSinceSaved({ ...SAVED, boot: null }, now),
    );
  });
});

// A phone whose real time is known, which flust never sees: the clocks are all it reads.
type Phone = { real: number; bootedAt: number; dateOffset: number; boots: number };

type Step =
  | { readonly kind: 'pass' | 'open' | 'date'; readonly ms: number }
  | { readonly kind: 'reboot'; readonly offMs: number; readonly ms: number };

function readClocks(phone: Phone): ClockReading {
  return {
    wall: SAVED.wall + phone.real + phone.dateOffset,
    elapsed: phone.real - phone.bootedAt,
    boot: phone.boots,
  };
}

const ios = (reading: ClockReading): ClockReading => ({ ...reading, boot: null });

const minutes = (max: number) => fc.integer({ min: 0, max: max * MS_PER_MINUTE });

const step: fc.Arbitrary<Step> = fc.oneof(
  // Asleep or awake: the elapsed clock counts both.
  fc.record({ kind: fc.constant('pass' as const), ms: minutes(12) }),
  fc.record({ kind: fc.constant('open' as const), ms: minutes(6) }),
  fc.record({
    kind: fc.constant('date' as const),
    ms: fc.oneof(
      fc.integer({ min: -40 * MS_PER_MINUTE, max: 40 * MS_PER_MINUTE }),
      fc.integer({ min: -400 * MS_PER_DAY, max: 400 * MS_PER_DAY }),
    ),
  }),
  fc.record({ kind: fc.constant('reboot' as const), offMs: minutes(5), ms: minutes(12) }),
);

const history = fc.record({
  uptime: fc.oneof(minutes(15), minutes(3 * 24 * 60)),
  steps: fc.array(step, { maxLength: 14 }),
});

type Opened = {
  readonly phase: FilterRequestPhase['phase'];
  // Since the request was made.
  readonly real: number;
  readonly counted: number;
  readonly sinceSave: number;
  readonly least: number;
  readonly left: number;
  // What Android makes of the same save at the same moment.
  readonly androidLeft: number;
};

// Makes a request, then lives through the steps. Each opening of flust resumes the request, counts
// it down for a while, and saves it with the clocks of that moment.
function openings(uptime: number, steps: readonly Step[]): Opened[] {
  const phone: Phone = { real: 0, bootedAt: -uptime, dateOffset: 0, boots: 1 };
  const opened: Opened[] = [];
  let request = requestWeakening('filter');
  let at = readClocks(phone);
  let savedReal = 0;

  for (const next of steps) {
    if (next.kind === 'pass') phone.real += next.ms;
    if (next.kind === 'date') phone.dateOffset += next.ms;
    if (next.kind === 'reboot') {
      phone.real += next.offMs;
      phone.bootedAt = phone.real;
      phone.boots += 1;
      phone.real += next.ms;
    }
    if (next.kind !== 'open') continue;

    const now = readClocks(phone);
    const current = resumeRequest({ request, at: ios(at) }, ios(now));
    opened.push({
      phase: requestPhase(current).phase,
      real: phone.real,
      counted: FULL - current.leftMs,
      sinceSave: phone.real - savedReal,
      least: timeSinceSaved(ios(at), ios(now)).least,
      left: current.leftMs,
      androidLeft: resumeRequest({ request, at }, now).leftMs,
    });
    phone.real += next.ms;
    request = elapseRequest(current, next.ms);
    if (requestPhase(request).phase === 'expired') break;
    at = readClocks(phone);
    savedReal = phone.real;
  }
  return opened;
}

describe('a request over any sequence of saves, date changes, reboots and reopenings', () => {
  async function check(expectation: (opened: Opened) => void) {
    await fc.assert(
      fc.property(history, ({ uptime, steps }) => {
        openings(uptime, steps).forEach(expectation);
      }),
      { numRuns: 2_000 },
    );
  }

  it('never counts more than the real time towards the wait', async () => {
    await check(({ phase, least, sinceSave, counted, real }) => {
      expect(least).toBeGreaterThanOrEqual(0);
      expect(least).toBeLessThanOrEqual(sinceSave);
      if (phase === 'waiting') expect(counted).toBeLessThanOrEqual(real);
    });
  });

  it('never asks for confirmation before 20 real minutes', async () => {
    await check(({ phase, real }) => {
      if (phase === 'confirm') expect(real).toBeGreaterThanOrEqual(FILTER_WAIT_MS);
    });
  });

  it('never leaves more time to confirm than Android would from the same save', async () => {
    await check(({ phase, left, androidLeft }) => {
      if (phase === 'confirm') expect(left).toBeLessThanOrEqual(androidLeft);
    });
  });

  // Otherwise the checks above could hold because no request ever got that far.
  it('reaches each phase', async () => {
    const samples = await fc.sample(history, { numRuns: 2_000, seed: 40 });
    const phases = samples.flatMap(({ uptime, steps }) =>
      openings(uptime, steps).map(({ phase }) => phase),
    );

    expect(new Set(phases)).toEqual(new Set(['waiting', 'confirm', 'expired']));
  });
});
