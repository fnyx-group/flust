import { openStorage, type Storage } from '@/data/open-storage';
import { localDayNumber } from '@/domain/local-time';
import { anyReminderOn, DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { MS_PER_DAY } from '@/domain/time';
import type { Notifier, ScheduledNotification } from '@/features/reminders/notifier-types';
import { createSerialRunner, syncReminders } from '@/features/reminders/reminder-sync';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';
import { zoneOffsetAt } from '@test/zones';

const paris = zoneOffsetAt('Europe/Paris');
const NOW = Date.UTC(2026, 2, 2, 9);
const LABELS = { channelName: 'Reminders', channelDescription: 'd', previewPlaceholder: 'p' };

function fakeNotifier(granted = true, neverAsked = false) {
  const planned: ScheduledNotification[][] = [];
  const notifier: Pick<Notifier, 'getPermission' | 'describe' | 'replace'> = {
    getPermission: async () => ({ granted, canAskAgain: true, neverAsked }),
    describe: jest.fn(async () => undefined),
    replace: async (notifications) => void planned.push([...notifications]),
  };
  return { notifier, planned };
}

async function setUp(started = true, fake = createFakeStorage()) {
  const storage = unwrap(await openStorage(fake.deps));
  if (started) {
    unwrap(
      await storage.onboarding.complete({
        journey: journeyOf(NOW - 2 * MS_PER_DAY),
        reasons: [],
        riskMoments: [],
        plans: [],
        ...NO_PROTECTION_SETTINGS,
      }),
    );
  }
  return storage;
}

function sync(
  storage: Storage,
  notifier: Pick<Notifier, 'getPermission' | 'describe' | 'replace'>,
  paused: () => boolean = () => false,
) {
  return syncReminders({
    storage,
    notifier,
    now: NOW,
    offsetAt: paris,
    labels: LABELS,
    bodyOf: (kind) => `text ${kind}`,
    paused,
  });
}

const CHECK_IN_ON = {
  ...DEFAULT_REMINDER_SETTINGS,
  checkIn: { on: true, minute: 21 * 60 },
  checkInSince: localDayNumber(NOW, paris),
};

describe('syncReminders', () => {
  it('cancels everything while every reminder is off', async () => {
    const storage = await setUp();
    const { notifier, planned } = fakeNotifier();
    expect(await sync(storage, notifier)).toBe('off');
    expect(planned).toEqual([[]]);
  });

  // The quote of the day is gone: what the version before had planned for it must go too.
  it.each([
    ['alone', false, 'off', []],
    ['beside the check-in', true, 'planned', ['check-in', 'return']],
  ] as const)('cancels an old quote of the day that was on %s', async (_, checkIn, end, kinds) => {
    const fake = createFakeStorage();
    const storage = await setUp(true, fake);
    const older = {
      checkIn: { on: checkIn, minute: 21 * 60 },
      thought: { on: true, minute: 8 * 60 },
      riskHours: false,
      ranks: false,
      checkInSince: checkIn ? localDayNumber(NOW, paris) : null,
    };
    const raw = await fake.rawDatabase();
    await raw.run("INSERT OR REPLACE INTO setting (key, value) VALUES ('reminders', ?)", [
      JSON.stringify(older),
    ]);
    await raw.close();
    const { notifier, planned } = fakeNotifier();
    expect(await sync(storage, notifier)).toBe(end);
    // One plan, which replaces the whole of the one before.
    expect(planned).toHaveLength(1);
    expect(new Set(planned[0]?.map((n) => n.body))).toEqual(
      new Set(kinds.map((kind) => `text ${kind}`)),
    );
  });

  it('plans the reminder accepted from the statistics, with the text of the risk moments', async () => {
    const storage = await setUp();
    const harderHours = { on: true, weekday: null, minute: 19 * 60 + 30 } as const;
    unwrap(await storage.reminders.save({ ...DEFAULT_REMINDER_SETTINGS, harderHours }));
    const { notifier, planned } = fakeNotifier();
    expect(await sync(storage, notifier)).toBe('planned');
    expect(new Set(planned[0]?.map((n) => n.body))).toEqual(
      new Set(['text risk-hours', 'text return']),
    );
    expect(new Set(planned[0]?.map((n) => n.route))).toEqual(new Set(['/']));
  });

  it('cancels everything while notifications are not allowed', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const { notifier, planned } = fakeNotifier(false);
    expect(await sync(storage, notifier)).toBe('not-allowed');
    expect(planned).toEqual([[]]);
  });

  // As after the restore of a backup made on another phone.
  it('leaves the reminders as they are on a phone that was never asked, for the caller to ask', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const { notifier, planned } = fakeNotifier(false, true);

    expect(await sync(storage, notifier, () => true)).toBe('paused');
    expect(await sync(storage, notifier)).toBe('unanswered');
    expect(planned).toEqual([]);
    expect(unwrap(await storage.reminders.load())).toEqual(CHECK_IN_ON);
  });

  // Android reads as refused from the moment the prompt opens.
  it('leaves the reminders as they are while the prompt has no answer', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    unwrap(await storage.reminders.savePromptOpen(true));
    const { notifier, planned } = fakeNotifier(false);

    expect(await sync(storage, notifier)).toBe('unanswered');
    expect(planned).toEqual([]);
    expect(unwrap(await storage.reminders.load())).toEqual(CHECK_IN_ON);
  });

  it.each([
    ['opens', false],
    ['is answered', true],
  ])('does the same when the prompt %s while the permission is read', async (_, before) => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    unwrap(await storage.reminders.savePromptOpen(before));
    const { notifier } = fakeNotifier(false);
    const during = {
      ...notifier,
      getPermission: async () => {
        unwrap(await storage.reminders.savePromptOpen(!before));
        return notifier.getPermission();
      },
    };

    expect(await sync(storage, during)).toBe('unanswered');
    expect(unwrap(await storage.reminders.load())).toEqual(CHECK_IN_ON);
  });

  it('takes a refusal for one once the permission was given', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    unwrap(await storage.reminders.savePromptOpen(true));

    expect(await sync(storage, fakeNotifier(true).notifier)).toBe('planned');
    expect(await sync(storage, fakeNotifier(false).notifier)).toBe('not-allowed');
  });

  it('asks nothing while every reminder is off', async () => {
    const storage = await setUp();
    expect(await sync(storage, fakeNotifier(false, true).notifier)).toBe('off');
  });

  it('stores every reminder as off once notifications are no longer allowed', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save({ ...CHECK_IN_ON, ranks: true }));
    await sync(storage, fakeNotifier(false).notifier);

    const stored = unwrap(await storage.reminders.load());
    expect(anyReminderOn(stored)).toBe(false);
    expect(stored.checkIn.minute).toBe(21 * 60);

    const { notifier, planned } = fakeNotifier(true);
    expect(await sync(storage, notifier)).toBe('off');
    expect(planned).toEqual([[]]);
  });

  it('plans nothing while paused for an erase, even from data read before', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const { notifier, planned } = fakeNotifier();
    let paused = false;
    const pausingNotifier = {
      ...notifier,
      getPermission: async () => {
        paused = true;
        return notifier.getPermission();
      },
    };
    expect(await sync(storage, pausingNotifier, () => paused)).toBe('paused');
    expect(planned).toEqual([]);
    expect(notifier.describe).not.toHaveBeenCalled();
  });

  it('plans every reminder with its text and screen, and names the channel', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const { notifier, planned } = fakeNotifier();

    expect(await sync(storage, notifier)).toBe('planned');
    expect(notifier.describe).toHaveBeenCalledWith(LABELS);
    const notifications = planned[0] ?? [];
    expect(notifications.map((n) => n.id)).toEqual(notifications.map((_, index) => index + 1));
    expect(notifications.at(0)).toMatchObject({ body: 'text check-in', route: '/check-in' });
    expect(notifications.at(-1)).toMatchObject({ body: 'text return', route: '/', floating: true });
  });

  it('skips a day that already has a check-in', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const today = localDayNumber(NOW, paris);
    unwrap(
      await storage.checkIns.save(today, NOW, { mood: 3, urge: 'none', context: [], note: null }),
    );
    const { notifier, planned } = fakeNotifier();

    await sync(storage, notifier);
    const days = (planned[0] ?? [])
      .filter((n) => n.route === '/check-in')
      .map((n) => localDayNumber(n.at, paris));
    expect(days).not.toContain(today);
  });

  it('reports a plan left partial, and plans everything again on the next sync', async () => {
    const storage = await setUp();
    unwrap(await storage.reminders.save(CHECK_IN_ON));
    const { notifier, planned } = fakeNotifier();
    const failing = {
      ...notifier,
      replace: async () => {
        throw new Error('Some reminders were not scheduled.');
      },
    };

    expect(await sync(storage, failing)).toBe('notifier-failed');
    expect(await sync(storage, notifier)).toBe('planned');

    const notifications = planned[0] ?? [];
    expect(notifications.length).toBeGreaterThan(1);
    expect(notifications.map((n) => n.id)).toEqual(notifications.map((_, index) => index + 1));
  });

  it('keeps what is planned when storage cannot be read', async () => {
    const storage = await setUp();
    await storage.close();
    const { notifier, planned } = fakeNotifier();
    expect(await sync(storage, notifier)).toBe('storage-failed');
    expect(planned).toEqual([]);
  });
});

describe('createSerialRunner', () => {
  function deferred() {
    let resolve: () => void = () => undefined;
    const promise = new Promise<void>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  it('runs one at a time, then once more for the requests made meanwhile', async () => {
    const gates = [deferred(), deferred()];
    let runs = 0;
    const { run } = createSerialRunner(async () => {
      const gate = gates[runs];
      runs += 1;
      await gate?.promise;
    });

    const first = run();
    void run();
    void run();
    expect(runs).toBe(1);
    gates[0]?.resolve();
    await new Promise((done) => setTimeout(done, 0));
    expect(runs).toBe(2);
    gates[1]?.resolve();
    await first;
    expect(runs).toBe(2);

    await run();
    expect(runs).toBe(3);
  });

  it('keeps running after a task fails', async () => {
    let runs = 0;
    const { run } = createSerialRunner(async () => {
      runs += 1;
      throw new Error('boom');
    });
    await run();
    await run();
    expect(runs).toBe(2);
  });

  it('is idle once every run, including the ones asked meanwhile, is over', async () => {
    const gate = deferred();
    let runs = 0;
    const runner = createSerialRunner(async () => {
      runs += 1;
      await gate.promise;
    });
    await runner.idle();

    void runner.run();
    void runner.run();
    let idle = false;
    void runner.idle().then(() => {
      idle = true;
    });
    await new Promise((done) => setTimeout(done, 0));
    expect(idle).toBe(false);
    gate.resolve();
    await runner.idle();
    expect(idle).toBe(true);
    expect(runs).toBe(2);
  });
});
