import type { EraseMarker } from '@/data/erase-marker';
import { createErrorLog, type BinaryFile } from '@/data/error-log-store';
import { createLaunchGuard, type TextFile } from '@/data/launch-guard';
import type { Storage } from '@/data/open-storage';
import { BACKUP_NAME, BACKUP_TEMP_NAME, DATABASE_NAME } from '@/data/storage-deps';
import { createStorageService } from '@/data/storage-service';
import { toEntry } from '@/domain/error-log';
import { ok } from '@/domain/result';
import { createEraseFlow, createEraseRuns, type EraseStep } from '@/features/storage/erase-flow';
import { createLaunchCheck } from '@/features/storage/launch-erase';
import { createEraseSteps, STEP_LIMIT_MS } from '@/lib/erase-steps';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeKeyStore, createFakeRandomBytes } from '@test/fakes/fake-key-store';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';

const VIDEO = 'a0'.repeat(16);
const ENTRY = toEntry({ at: 1, kind: 'backup-discarded' });

// Every step of an erase, in order, named after what it does.
const STEPS = [
  'pause reminders',
  'write marker',
  'clear reminders',
  'stop recorder',
  'stop player',
  'close',
  `remove ${BACKUP_TEMP_NAME}`,
  `remove ${BACKUP_NAME}`,
  `remove ${DATABASE_NAME}`,
  'remove key',
  'list videos',
  'remove video',
  'clear filter',
  'remove log',
  'remove log key',
  'remove launch counter',
  'remove marker',
] as const;

type Step = (typeof STEPS)[number];

// What is on the phone: it outlives the process. A step can fail for good, or never answer, until
// the phone "restarts".
function createPhone() {
  const fake = createFakeStorage();
  const logKeyStore = createFakeKeyStore();
  const logRandom = createFakeRandomBytes();
  const phone = {
    marker: false,
    reminders: 1,
    // What Apple's store holds on an iPhone.
    filter: true,
    log: null as Uint8Array | null,
    counter: null as string | null,
    events: [] as string[],
    broken: null as { step: Step; how: 'fails' | 'hangs'; reached: () => void } | null,
    left: () => [
      ...fake.disk.stored.keys(),
      ...fake.disk.videos,
      ...(fake.keyStore.value === null ? [] : ['key']),
      ...(phone.log === null ? [] : ['log']),
      ...(logKeyStore.value === null ? [] : ['log key']),
      ...(phone.reminders === 0 ? [] : ['reminders']),
      ...(phone.filter ? ['filter'] : []),
      ...(phone.marker ? ['marker'] : []),
    ],
  };

  function step(name: Step, task: () => Promise<void>): () => Promise<void>;
  function step<T>(name: Step, task: () => Promise<T>): () => Promise<T>;
  function step<T>(name: Step, task: () => Promise<T>): () => Promise<T> {
    return async () => {
      phone.events.push(name);
      const { broken } = phone;
      if (broken?.step === name) {
        broken.reached();
        if (broken.how === 'fails') throw new Error(`${name} failed`);
        return new Promise<T>(() => undefined);
      }
      return task();
    };
  }

  // One run of the app: everything in memory is new.
  function process(clearFilter = async () => void (phone.filter = false)) {
    const { files, videoFiles } = fake.disk;
    const eraseSteps = createEraseSteps();
    const storageDeps: Parameters<typeof createStorageService>[0] = {
      ...fake.deps,
      driver: {
        open: async (name, key) => {
          phone.events.push('open database');
          return fake.disk.driver.open(name, key);
        },
      },
      files: {
        ...files,
        remove: (name) => step(`remove ${name}` as Step, async () => files.remove(name))(),
      },
      keyStore: {
        get: () => fake.keyStore.get(),
        set: (value) => fake.keyStore.set(value),
        remove: step('remove key', async () => fake.keyStore.remove()),
      },
      videoFiles: {
        list: step('list videos', async () => videoFiles.list()),
        remove: (name) => step('remove video', async () => videoFiles.remove(name))(),
      },
      stopRecorder: step('stop recorder', async () => undefined),
      stopPlayer: step('stop player', async () => undefined),
    };
    const service = createStorageService(storageDeps, undefined, eraseSteps);
    const logFile: BinaryFile = {
      read: async () => phone.log,
      write: async (bytes) => void (phone.log = bytes),
      remove: step('remove log', async () => void (phone.log = null)),
    };
    const errorLog = createErrorLog({
      keyStore: {
        get: () => logKeyStore.get(),
        set: (value) => logKeyStore.set(value),
        remove: step('remove log key', async () => logKeyStore.remove()),
      },
      randomBytes: logRandom,
      box: { seal: async (plain) => plain, open: async (sealed) => sealed },
      file: logFile,
    });
    const counterFile: TextFile = {
      read: async () => phone.counter,
      // Broken with the rest of its file: the counter can then neither go nor be set to zero.
      write: async (text) => {
        if (phone.broken?.step === 'remove launch counter') throw new Error('counter broken');
        phone.counter = text;
      },
      remove: step('remove launch counter', async () => void (phone.counter = null)),
    };
    const launchGuard = createLaunchGuard(counterFile);
    const marker: EraseMarker = {
      write: step('write marker', async () => void (phone.marker = true)),
      exists: async () => phone.marker,
      remove: step('remove marker', async () => void (phone.marker = false)),
    };
    const steps: EraseStep[] = [];
    const runs = createEraseRuns(eraseSteps);
    const flow = createEraseFlow({
      reset: (storage) => service.reset(storage),
      applyDeviceLanguage: async () => undefined,
      pauseReminders: step('pause reminders', async () => () => undefined),
      clearReminders: step('clear reminders', async () => void (phone.reminders = 0)),
      eraseFilter: step('clear filter', clearFilter),
      eraseDiagnostics: async () => {
        const cleared = await errorLog.clear();
        const counterGone = await launchGuard.finish();
        return cleared.ok && counterGone;
      },
      pauseDiagnostics: () => errorLog.pause(),
      marker,
      runs,
      show: (shown) => void steps.push(shown),
    });

    // What the gates do: nothing opens before the marker is dealt with.
    async function launch() {
      let clear = false;
      let unknown = false;
      await createLaunchCheck({
        marker,
        running: () => runs.current !== null,
        unfinished: eraseSteps.unfinished,
        finish: flow.eraseWithoutStorage,
        show: (shown) => {
          clear = shown === 'clear';
          unknown = shown === 'unknown';
        },
      }).check();
      const opens = clear || steps.at(-1) === 'erased' || steps.at(-1) === 'filter-left';
      if (!opens) return { shown: unknown ? 'unknown' : steps.at(-1), storage: null };
      await launchGuard.begin();
      return { shown: steps.at(-1) ?? 'clear', storage: unwrap(await service.open()) };
    }

    // Closes as the app does, through the step that a test can break.
    const closing = (storage: Storage) => ({ close: step('close', () => storage.close()) });

    return { service, errorLog, flow, marker, steps, launch, closing };
  }

  return { fake, phone, process };
}

// A phone with something of everything.
async function full() {
  const { fake, phone, process } = createPhone();
  const app = process();
  const { storage } = await app.launch();
  if (storage === null) throw new Error('Expected open storage');
  unwrap(
    await storage.onboarding.complete({
      journey: journeyOf(Date.UTC(2026, 0, 1)),
      reasons: [],
      riskMoments: [],
      plans: [],
      ...NO_PROTECTION_SETTINGS,
    }),
  );
  await app.errorLog.record(ENTRY);
  fake.disk.videos.add(VIDEO);
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_NAME);
  await fake.disk.files.copy(DATABASE_NAME, BACKUP_TEMP_NAME);
  const oldKey = fake.keyStore.value;
  phone.events.length = 0;
  return { fake, phone, process, app, storage, oldKey };
}

// Erases with one step broken, then kills the process once that step is reached or the erase ends.
async function erase(
  { phone, app, storage }: Awaited<ReturnType<typeof full>>,
  step: Step,
  how: 'fails' | 'hangs',
) {
  const reached = new Promise<void>((resolve) => {
    phone.broken = { step, how, reached: resolve };
  });
  const done = app.flow.eraseAll(app.closing(storage));
  await (how === 'hangs' ? reached : done);
  expect(phone.events).toContain(step);
  phone.broken = null;
}

// The app as it is on a new phone.
async function expectNew(
  { fake, phone, oldKey }: Awaited<ReturnType<typeof full>>,
  { storage, errorLog }: { storage: Storage | null; errorLog: ReturnType<typeof createErrorLog> },
  // Left by an erase that took everything else.
  filter = false,
) {
  expect(storage).not.toBeNull();
  expect(await storage?.journey.load()).toEqual(ok(null));
  expect(await errorLog.entries()).toEqual([]);
  expect(fake.keyStore.value).not.toBe(oldKey);
  expect(phone.marker).toBe(false);
  expect(phone.reminders).toBe(0);
  expect(phone.filter).toBe(filter);
  expect([...fake.disk.videos]).toEqual([]);
  expect([...fake.disk.stored.keys()]).toEqual([DATABASE_NAME]);
}

describe('an erase without any failure', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('takes every step, the marker before any deletion and last', async () => {
    const all = await full();
    await all.app.flow.eraseAll(all.app.closing(all.storage));
    expect([...new Set(all.phone.events)]).toEqual([...STEPS]);
    expect(all.phone.left()).toEqual([]);
  });

  it('removes the marker only once everything else is gone', async () => {
    const all = await full();
    await erase(all, 'remove marker', 'hangs');
    expect(all.phone.left()).toEqual(['marker']);
  });
});

describe('a restart after an erase cut short', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  // Nothing is erased before the marker is written: a process that dies while writing it leaves
  // the app as it was, and the person asks again. That one step has its own tests below.
  const afterMarker = STEPS.filter((step) => step !== 'write marker');

  it.each(afterMarker)('finishes it when "%s" never answers', async (step) => {
    const all = await full();
    await erase(all, step, 'hangs');
    expect(all.phone.marker).toBe(true);
    all.phone.events.length = 0;

    const next = all.process();
    const { shown, storage } = await next.launch();
    expect(shown).toBe('erased');
    expect(all.phone.events.indexOf('open database')).toBeGreaterThan(
      all.phone.events.indexOf('remove marker'),
    );
    await expectNew(all, { storage, errorLog: next.errorLog });
  });

  // Failing to stop or to close leaves nothing behind, so that erase is already finished.
  const harmless: readonly Step[] = ['stop recorder', 'stop player', 'close'];
  // The filter has its own tests below.
  const ofTheData = afterMarker.filter((step) => step !== 'clear filter');

  it.each(ofTheData)('never reopens old data when "%s" fails', async (step) => {
    const all = await full();
    await erase(all, step, 'fails');
    const finished = harmless.includes(step);
    expect(all.app.steps.at(-1)).toBe(finished ? 'erased' : 'erase-failed');
    expect(all.phone.marker).toBe(!finished);
    expect(all.phone.events).not.toContain('open database');
    all.phone.events.length = 0;

    const next = all.process();
    const { shown, storage } = await next.launch();
    expect(shown).toBe(finished ? 'clear' : 'erased');
    await expectNew(all, { storage, errorLog: next.errorLog });
  });

  it.each(ofTheData.filter((step) => !harmless.includes(step)))(
    'opens nothing while "%s" still fails, then starts as new',
    async (step) => {
      const all = await full();
      await erase(all, step, 'fails');
      all.phone.events.length = 0;

      all.phone.broken = { step, how: 'fails', reached: () => undefined };
      const stuck = await all.process().launch();
      expect(stuck).toEqual({ shown: 'erase-failed', storage: null });
      expect(all.phone.events).not.toContain('open database');
      expect(all.phone.marker).toBe(true);

      all.phone.broken = null;
      const next = all.process();
      const { storage } = await next.launch();
      await expectNew(all, { storage, errorLog: next.errorLog });
    },
  );

  it('is not needed when only the marker could not be written', async () => {
    const all = await full();
    await erase(all, 'write marker', 'fails');
    expect(all.app.steps.at(-1)).toBe('erased');

    const next = all.process();
    const { storage } = await next.launch();
    await expectNew(all, { storage, errorLog: next.errorLog });
  });

  it('erases nothing when the process dies before the marker is written', async () => {
    const all = await full();
    const before = all.phone.left();
    await erase(all, 'write marker', 'hangs');
    expect(all.phone.left()).toEqual(before);

    // The backup of an interrupted migration is restored, as at any launch.
    const { shown, storage } = await all.process().launch();
    expect(shown).toBe('clear');
    expect(await storage?.journey.load()).not.toEqual(ok(null));
  });

  it('keeps what the person records after the erase', async () => {
    const all = await full();
    await erase(all, 'remove key', 'fails');
    const { storage } = await all.process().launch();
    unwrap(await (storage ?? all.storage).settings.saveLanguage('fr'));
    await storage?.close();

    const next = await all.process().launch();
    expect(next.shown).toBe('clear');
    expect(await next.storage?.settings.loadLanguage()).toEqual(ok('fr'));
  });
});

// Apple's store holds none of the person's data: a filter left there keeps nobody out.
describe('an erase that cannot clear the filter', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const record = async (storage: Storage | null) => {
    if (storage === null) throw new Error('Expected open storage');
    unwrap(await storage.settings.saveLanguage('fr'));
    await storage.close();
  };

  it('ends, with no marker, and never erases what the person records next', async () => {
    const all = await full();
    await erase(all, 'clear filter', 'fails');
    expect(all.app.steps.at(-1)).toBe('filter-left');
    expect(all.phone.left()).toEqual(['filter']);

    const next = all.process();
    const first = await next.launch();
    expect(first.shown).toBe('clear');
    await expectNew(all, { storage: first.storage, errorLog: next.errorLog }, true);
    await record(first.storage);

    const later = await all.process().launch();
    expect(later.shown).toBe('clear');
    expect(await later.storage?.settings.loadLanguage()).toEqual(ok('fr'));
    expect(all.phone.filter).toBe(true);
  });

  it('ends when the store never answers', async () => {
    const all = await full();
    all.phone.broken = { step: 'clear filter', how: 'hangs', reached: () => undefined };
    const done = all.app.flow.eraseAll(all.app.closing(all.storage));
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await done;
    expect(all.app.steps.at(-1)).toBe('filter-left');
    expect(all.phone.left()).toEqual(['filter']);
    expect((await all.app.service.open()).ok).toBe(true);
  });

  // Killed at each step from there: until the marker is gone, the next launch erases again, and
  // there is nothing new to lose.
  it.each(['remove log', 'remove log key', 'remove launch counter', 'remove marker'] as const)(
    'is finished by the next launch when flust is killed at "%s", the filter still there',
    async (step) => {
      const all = await full();
      const refuse = () => Promise.reject(new Error('not-cleared'));
      const app = all.process(refuse);
      const killed = new Promise<void>((resolve) => {
        all.phone.broken = { step, how: 'hangs', reached: resolve };
      });
      void app.flow.eraseAll(app.closing(all.storage));
      await killed;
      expect(all.phone.marker).toBe(true);
      all.phone.broken = null;

      const next = all.process(refuse);
      const { shown, storage } = await next.launch();
      expect(shown).toBe('filter-left');
      await expectNew(all, { storage, errorLog: next.errorLog }, true);
      await record(storage);
      expect((await all.process(refuse).launch()).shown).toBe('clear');
    },
  );

  it('fails as before, with its marker, when the data is not gone either', async () => {
    const all = await full();
    await erase(all, 'remove key', 'fails');
    expect(all.app.steps.at(-1)).toBe('erase-failed');
    expect(all.phone.events).not.toContain('clear filter');
    expect(all.phone.left()).toContain('marker');
    expect(all.phone.left()).toContain('filter');
  });
});

describe('a marker that cannot be read', () => {
  it('opens nothing and erases nothing', async () => {
    const all = await full();
    const before = all.phone.left();
    const shown: string[] = [];
    const finish = jest.fn(async () => undefined);
    await createLaunchCheck({
      marker: { exists: () => Promise.reject(new Error('storage unavailable')) },
      running: () => false,
      unfinished: () => false,
      finish,
      show: (step) => void shown.push(step),
    }).check();
    expect(shown).toEqual(['unknown']);
    expect(finish).not.toHaveBeenCalled();
    expect(all.phone.left()).toEqual(before);
  });
});

describe('createLaunchCheck', () => {
  afterEach(() => jest.useRealTimers());

  function setUp(
    exists: () => Promise<boolean>,
    running: () => boolean = () => false,
    unfinished: () => boolean = () => false,
  ) {
    const shown: string[] = [];
    const finish = jest.fn(async () => undefined);
    const launch = createLaunchCheck({
      marker: { exists },
      running,
      unfinished,
      finish,
      show: (step) => void shown.push(step),
    });
    return { shown, finish, launch };
  }

  it('waits for an erase that runs but has not written its marker yet', async () => {
    const { shown, finish, launch } = setUp(
      async () => false,
      () => true,
    );
    await launch.check();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(shown).toEqual([]);
  });

  it('waits for an erase that begins while the marker is read', async () => {
    let running = false;
    const { finish, launch } = setUp(
      async () => {
        running = true;
        return false;
      },
      () => running,
    );
    await launch.check();
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('opens and erases nothing when reading the marker never answers', async () => {
    jest.useFakeTimers();
    const { shown, finish, launch } = setUp(() => new Promise(() => undefined));
    const done = launch.check();
    await jest.advanceTimersByTimeAsync(STEP_LIMIT_MS);
    await done;
    expect(shown).toEqual(['unknown']);
    expect(finish).not.toHaveBeenCalled();
  });

  // That step may be the one that writes the marker.
  it('opens nothing while a step of an erase is still going, then looks again', async () => {
    let marker = false;
    let unfinished = true;
    const { shown, finish, launch } = setUp(
      async () => marker,
      undefined,
      () => unfinished,
    );
    await launch.check();
    expect(shown).toEqual(['unknown']);
    expect(finish).not.toHaveBeenCalled();

    marker = true;
    unfinished = false;
    await launch.check();
    expect(shown).toEqual(['unknown']);
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('opens nothing when that step settles while the marker is read', async () => {
    let unfinished = true;
    const { shown, launch } = setUp(
      async () => {
        unfinished = false;
        return false;
      },
      undefined,
      () => unfinished,
    );
    await launch.check();
    expect(shown).toEqual(['unknown']);
  });

  it('opens nothing when a step becomes late while the marker is read', async () => {
    let unfinished = false;
    const { shown, launch } = setUp(
      async () => {
        unfinished = true;
        return false;
      },
      undefined,
      () => unfinished,
    );
    await launch.check();
    expect(shown).toEqual(['unknown']);
  });

  it('ignores a check that a newer one has replaced', async () => {
    const answers: ((marker: boolean) => void)[] = [];
    const { shown, finish, launch } = setUp(
      () => new Promise((resolve) => void answers.push(resolve)),
    );
    const old = launch.check();
    const latest = launch.check();
    answers[1]?.(false);
    await latest;
    expect(shown).toEqual(['clear']);

    answers[0]?.(true);
    await old;
    expect(shown).toEqual(['clear']);
    expect(finish).not.toHaveBeenCalled();
  });

  it('ignores a check that was cancelled', async () => {
    const { shown, launch } = setUp(async () => false);
    const done = launch.check();
    launch.cancel();
    await done;
    expect(shown).toEqual([]);
  });
});
