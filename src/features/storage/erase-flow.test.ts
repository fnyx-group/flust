import { err, ok } from '@/domain/result';
import {
  createErasedNotice,
  createEraseFlow,
  createEraseRuns,
} from '@/features/storage/erase-flow';
import { onReminderSyncIdle, pauseReminderSync } from '@/features/reminders/sync-requests';
import { createEraseSteps, STEP_LIMIT_MS } from '@/lib/erase-steps';

function setUp(
  resets: ('ok' | 'fail')[],
  clearReminders: 'ok' | 'fail' = 'ok',
  diagnostics: ('ok' | 'fail')[] = [],
  throws: ('language' | 'pause' | 'filter' | 'diagnostics' | 'mark' | 'unmark')[] = [],
) {
  const events: string[] = [];
  const flow = createEraseFlow({
    reset: async (storage) => {
      await storage?.close();
      events.push('reset');
      return resets.shift() === 'fail' ? err('reset-failed') : ok(undefined);
    },
    applyDeviceLanguage: async () => {
      events.push('device language');
      if (throws.includes('language')) throw new Error('i18n unavailable');
    },
    pauseReminders: async () => {
      events.push('pause');
      if (throws.includes('pause')) throw new Error('sync stuck');
      return () => void events.push('resume');
    },
    clearReminders: async () => {
      events.push('reminders');
      if (clearReminders === 'fail') throw new Error('notifications unavailable');
    },
    eraseFilter: async () => {
      events.push('filter');
      if (throws.includes('filter')) throw new Error('not-cleared');
    },
    eraseDiagnostics: async () => {
      events.push('diagnostics');
      if (throws.includes('diagnostics')) throw new Error('file system unavailable');
      return diagnostics.shift() !== 'fail';
    },
    pauseDiagnostics: () => {
      events.push('pause log');
      return () => void events.push('resume log');
    },
    marker: {
      write: async () => {
        events.push('mark');
        if (throws.includes('mark')) throw new Error('storage full');
      },
      exists: async () => false,
      remove: async () => {
        events.push('unmark');
        if (throws.includes('unmark')) throw new Error('storage unavailable');
      },
    },
    runs: createEraseRuns(createEraseSteps()),
    show: (step) => void events.push(step),
  });
  const storage = { close: async () => void events.push('close') };
  return { events, flow, storage };
}

describe('createEraseFlow', () => {
  it('hides every screen, pauses and cancels reminders, erases, cancels them again, clears the filter, then reopens', async () => {
    const { events, flow, storage } = setUp(['ok']);

    await flow.eraseAll(storage);
    expect(events).toEqual([
      'erasing',
      'pause log',
      'pause',
      'mark',
      'reminders',
      'close',
      'reset',
      'reminders',
      'filter',
      'diagnostics',
      'unmark',
      'device language',
      'erased',
      'resume',
      'resume log',
    ]);
  });

  it('still shows the end of the erase when the device language cannot be applied', async () => {
    const { events, flow, storage } = setUp(['ok'], 'ok', [], ['language']);

    await flow.eraseAll(storage);
    expect(events.slice(-4)).toEqual(['device language', 'erased', 'resume', 'resume log']);
  });

  it.each(['pause', 'diagnostics'] as const)(
    'shows the failure, never "erasing" for good, when a step throws (%s)',
    async (step) => {
      const { events, flow, storage } = setUp(['ok'], 'ok', [], [step]);

      await flow.eraseAll(storage);
      expect(events).toContain('erase-failed');
      expect(events).not.toContain('erased');
      expect(events.at(-1)).toBe('resume log');
    },
  );

  it('still erases the data when reminders cannot be paused', async () => {
    const { events, flow, storage } = setUp(['ok'], 'ok', [], ['pause']);

    await flow.eraseAll(storage);
    expect(events).toContain('close');
    expect(events).toContain('reset');
    expect(events).toContain('diagnostics');
    expect(events).not.toContain('erased');
  });

  it('still erases the data when reminders cannot be cancelled, and reports it', async () => {
    const { events, flow, storage } = setUp(['ok'], 'fail');

    await flow.eraseAll(storage);
    expect(events).toContain('reset');
    expect(events).toContain('diagnostics');
    expect(events).not.toContain('unmark');
    expect(events.at(-3)).toBe('erase-failed');
  });

  // The data is gone, so the marker goes too: left, it would erase the next journey.
  it('ends the erase when only the filter cannot be cleared, and says that it is left', async () => {
    const { events, flow, storage } = setUp(['ok'], 'ok', [], ['filter']);

    await flow.eraseAll(storage);
    expect(events.slice(events.indexOf('filter'))).toEqual([
      'filter',
      'diagnostics',
      'unmark',
      'device language',
      'filter-left',
      'resume',
      'resume log',
    ]);
  });

  it.each([
    ['reminders cannot be cancelled', 'fail', ['filter']],
    ['reminders cannot be paused', 'ok', ['filter', 'pause']],
    ['the error log stays', 'ok', ['filter', 'diagnostics']],
    ['the marker stays', 'ok', ['filter', 'unmark']],
  ] as const)('fails as before when the filter is left and %s', async (_, reminders, throws) => {
    const { events, flow, storage } = setUp(['ok'], reminders, [], [...throws]);

    await flow.eraseAll(storage);
    expect(events).toContain('erase-failed');
    expect(events).not.toContain('filter-left');
  });

  // Otherwise an erase that fails would turn the filter off without its wait.
  it('leaves the filter on when the data could not be erased', async () => {
    const { events, flow, storage } = setUp(['fail']);

    await flow.eraseAll(storage);
    expect(events).not.toContain('filter');
  });

  it('still erases when the marker cannot be written', async () => {
    const { events, flow, storage } = setUp(['ok'], 'ok', [], ['mark']);

    await flow.eraseAll(storage);
    expect(events).toContain('reset');
    expect(events).toContain('erased');
  });

  it('tries again to write a marker when the erase did not finish', async () => {
    const { events, flow, storage } = setUp(['fail'], 'ok', [], ['mark']);

    await flow.eraseAll(storage);
    expect(events.filter((event) => event === 'mark')).toHaveLength(2);
    expect(events.indexOf('reset')).toBeLessThan(events.lastIndexOf('mark'));
  });

  // It would erase what the person records next, at the launch after.
  it('never opens the app while the marker stays', async () => {
    const { events, flow, storage } = setUp(['ok'], 'ok', [], ['unmark']);

    await flow.eraseAll(storage);
    expect(events).toContain('erase-failed');
    expect(events).not.toContain('erased');
  });

  it('shows the failure and keeps the language when erasing fails', async () => {
    const { events, flow, storage } = setUp(['fail']);

    await flow.eraseAll(storage);
    expect(events).toEqual([
      'erasing',
      'pause log',
      'pause',
      'mark',
      'reminders',
      'close',
      'reset',
      'reminders',
      'erase-failed',
      'resume',
      'resume log',
    ]);
  });

  it('erases again without storage on retry, and never opens what is left', async () => {
    const { events, flow, storage } = setUp(['fail', 'ok']);
    await flow.eraseAll(storage);
    events.length = 0;

    await flow.eraseWithoutStorage();
    expect(events).toEqual([
      'erasing',
      'pause log',
      'pause',
      'mark',
      'reminders',
      'reset',
      'reminders',
      'filter',
      'diagnostics',
      'unmark',
      'device language',
      'erased',
      'resume',
      'resume log',
    ]);
  });

  it('shows the failure when the error log or the launch counter cannot be erased', async () => {
    const { events, flow, storage } = setUp(['ok', 'ok'], 'ok', ['fail']);

    await flow.eraseAll(storage);
    expect(events).toContain('erase-failed');
    expect(events).not.toContain('erased');

    events.length = 0;
    await flow.eraseWithoutStorage();
    expect(events).toEqual([
      'erasing',
      'pause log',
      'pause',
      'mark',
      'reminders',
      'reset',
      'reminders',
      'filter',
      'diagnostics',
      'unmark',
      'device language',
      'erased',
      'resume',
      'resume log',
    ]);
  });

  it('never erases the error log when the data could not be erased', async () => {
    const { events, flow, storage } = setUp(['fail']);

    await flow.eraseAll(storage);
    expect(events).not.toContain('diagnostics');
  });

  it('ignores a second request while one runs', async () => {
    const { events, flow, storage } = setUp(['ok', 'ok']);

    await Promise.all([flow.eraseAll(storage), flow.eraseWithoutStorage()]);
    expect(events.filter((event) => event === 'reset')).toHaveLength(1);
  });

  it('can run again once the previous one is done', async () => {
    const { events, flow } = setUp(['fail', 'fail']);

    await flow.eraseWithoutStorage();
    await flow.eraseWithoutStorage();
    expect(events.filter((event) => event === 'reset')).toHaveLength(2);
  });
});

type Deps = Parameters<typeof createEraseFlow>[0];

// The flows of two roots in one process, as when Android mounts the app again during an erase.
function twoFlows(changes: Partial<Deps> = {}) {
  const runs = createEraseRuns(createEraseSteps());
  let resets = 0;
  const base: Omit<Deps, 'show'> = {
    reset: async () => {
      resets += 1;
      return ok(undefined);
    },
    applyDeviceLanguage: async () => undefined,
    pauseReminders: async () => () => undefined,
    clearReminders: async () => undefined,
    eraseFilter: async () => undefined,
    eraseDiagnostics: async () => true,
    pauseDiagnostics: () => () => undefined,
    marker: {
      write: async () => undefined,
      exists: async () => false,
      remove: async () => undefined,
    },
    runs,
    ...changes,
  };
  const flow = () => {
    const steps: string[] = [];
    return { steps, ...createEraseFlow({ ...base, show: (step) => void steps.push(step) }) };
  };
  return { runs, first: flow(), second: flow(), resets: () => resets };
}

describe('two erases in one process', () => {
  it('runs one only: the second flow waits for it and shows how it ends', async () => {
    const { first, second, resets, runs } = twoFlows();
    await Promise.all([
      first.eraseAll({ close: async () => undefined }),
      second.eraseWithoutStorage(),
    ]);

    expect(resets()).toBe(1);
    expect(first.steps).toEqual(['erasing', 'erased']);
    expect(second.steps).toEqual(['erasing', 'erased']);
    expect(runs.current).toBeNull();
  });

  it('shows the failure in both, and either can then try again', async () => {
    const results = [err('reset-failed' as const), ok(undefined)];
    const { first, second } = twoFlows({ reset: async () => results.shift() ?? ok(undefined) });
    await Promise.all([first.eraseWithoutStorage(), second.eraseWithoutStorage()]);
    expect(first.steps).toEqual(['erasing', 'erase-failed']);
    expect(second.steps).toEqual(['erasing', 'erase-failed']);

    await second.eraseWithoutStorage();
    expect(second.steps.slice(2)).toEqual(['erasing', 'erased']);
  });

  it('says in both that the filter is left', async () => {
    const { first, second } = twoFlows({ eraseFilter: () => Promise.reject(new Error('kept')) });
    await Promise.all([first.eraseWithoutStorage(), second.eraseWithoutStorage()]);
    expect(first.steps).toEqual(['erasing', 'filter-left']);
    expect(second.steps).toEqual(['erasing', 'filter-left']);
  });

  it('closes the storage of the flow that waits', async () => {
    const { first, second } = twoFlows();
    const close = jest.fn(async () => undefined);
    await Promise.all([first.eraseWithoutStorage(), second.eraseAll({ close })]);
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('an erase that ends while another flow closes its storage', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // The app may have opened again by then: a second erase would delete what was recorded since.
  it('is the only one, and its end is shown once', async () => {
    const { first, second, resets } = twoFlows();
    const done = first.eraseWithoutStorage();
    const joined = second.eraseAll({ close: () => new Promise<void>(() => undefined) });
    await done;
    expect(first.steps).toEqual(['erasing', 'erased']);

    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await joined;
    expect(resets()).toBe(1);
    expect(second.steps).toEqual(['erasing', 'erased']);
  });
});

describe('a reminder plan being made', () => {
  it('is waited for, even though the screens go while the marker is written', async () => {
    let waited = false;
    const unregister = onReminderSyncIdle(async () => {
      waited = true;
    });
    const { first } = twoFlows({
      pauseReminders: pauseReminderSync,
      marker: {
        // The screens that plan reminders unmount meanwhile.
        write: async () => unregister(),
        exists: async () => false,
        remove: async () => undefined,
      },
    });

    await first.eraseWithoutStorage();
    expect(waited).toBe(true);
  });
});

describe('a step that never answers', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const never = () => new Promise<never>(() => undefined);
  const marker = {
    write: async () => undefined,
    exists: async () => false,
    remove: async () => undefined,
  };

  it.each<[string, Partial<Deps>]>([
    ['writing the marker', { marker: { ...marker, write: never } }],
    ['pausing reminders', { pauseReminders: never }],
    ['cancelling reminders', { clearReminders: never }],
    ['erasing the log', { eraseDiagnostics: never }],
    ['removing the marker', { marker: { ...marker, remove: never } }],
  ])('still erases the data, then shows the failure (%s)', async (_, changes) => {
    const { first, resets } = twoFlows(changes);
    const done = first.eraseWithoutStorage();
    await jest.advanceTimersByTimeAsync(4 * STEP_LIMIT_MS);
    await done;

    expect(resets()).toBe(1);
    expect(first.steps).toEqual(['erasing', 'erase-failed']);
  });

  // It deletes no data, and the calls to Apple's store wait for each other.
  it('ends the erase when only clearing the filter never answers, and says that it is left', async () => {
    const { first, runs } = twoFlows({ eraseFilter: never });
    const done = first.eraseWithoutStorage();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await done;

    expect(first.steps).toEqual(['erasing', 'filter-left']);
    expect(runs.steps.unfinished()).toBe(false);
  });

  it('opens once the late step has settled, after another try', async () => {
    let settle: () => void = () => undefined;
    const writes = [
      () => new Promise<void>((resolve) => void (settle = resolve)),
      async () => undefined,
    ];
    const { first } = twoFlows({
      marker: { ...marker, write: () => (writes.shift() ?? (async () => undefined))() },
    });
    const done = first.eraseWithoutStorage();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await done;
    expect(first.steps.at(-1)).toBe('erase-failed');

    await first.eraseWithoutStorage();
    expect(first.steps.at(-1)).toBe('erase-failed');

    settle();
    await first.eraseWithoutStorage();
    expect(first.steps.at(-1)).toBe('erased');
  });

  it('lets reminders resume when the pause comes too late', async () => {
    let pausedLate: (resume: () => void) => void = () => undefined;
    const resume = jest.fn();
    const { first } = twoFlows({
      pauseReminders: () => new Promise((resolve) => void (pausedLate = resolve)),
    });
    const done = first.eraseWithoutStorage();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await done;

    pausedLate(resume);
    await jest.advanceTimersByTimeAsync(0);
    expect(resume).toHaveBeenCalledTimes(1);
  });
});

describe('createErasedNotice', () => {
  it('is waiting at once after a launch that finished an erase', () => {
    const notice = createErasedNotice('erased');
    expect(notice.take()).toBe(true);
    expect(notice.take()).toBe(false);
  });

  it('is taken once after each erase', () => {
    const notice = createErasedNotice();
    expect(notice.take()).toBe(false);
    notice.mark('erased');
    expect(notice.pending()).toBe(true);
    expect(notice.take()).toBe(true);
    expect(notice.pending()).toBe(false);
    expect(notice.take()).toBe(false);
  });

  it('keeps that the filter is left until the person has read it', () => {
    const notice = createErasedNotice('filter-left');
    expect(notice.filterLeft()).toBe(true);
    notice.filterLeftRead();
    expect(notice.filterLeft()).toBe(false);
    // The screen just read has said that the data is gone.
    expect(notice.take()).toBe(false);

    notice.mark('filter-left');
    expect(notice.filterLeft()).toBe(true);
    notice.mark('erased');
    expect(notice.filterLeft()).toBe(false);
  });
});
