import type { FilterRepository } from '@/data/filter-repository';
import { MIGRATIONS } from '@/data/migrations';
import { openStorage } from '@/data/open-storage';
import { commitRestore, prepareRestore } from '@/data/restore-database';
import { createScreenTimeBridge } from '@/data/screen-time-bridge';
import { filterView } from '@/domain/filter-state';
import type { SavedChoice, ScreenTimeState } from '@/domain/screen-time';
import { err, ok } from '@/domain/result';
import { createScreenTimeFilter } from '@/features/filter/screen-time-filter';
import { ASKING_SHOWN_MS, DOUBT_READS, DOUBT_STEP_MS } from '@/features/filter/screen-time-keeper';
import type { AppActivity } from '@/features/clock/minute-clock';
import { createLockController } from '@/features/lock/lock-controller';
import { UNANSWERED_MS, whenUnanswered } from '@/features/lock/unanswered';
import { STEP_LIMIT_MS } from '@/lib/erase-steps';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeScreenTime, hold } from '@test/fakes/fake-screen-time';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';

const CERTAIN_MS = DOUBT_READS * DOUBT_STEP_MS;
const HELD = { authorization: 'approved', policy: 'current' } as const;

// What survives flust: Apple's side, and the database.
function createPhone(state: Partial<ScreenTimeState> = {}, saved: SavedChoice = null) {
  const { phone, native } = createFakeScreenTime(state);
  const database = { saved, broken: false, keepsOff: false, onSave: () => undefined as void };
  const repository: Pick<FilterRepository, 'loadWanted' | 'saveWanted' | 'clearWanted'> = {
    loadWanted: async () => (database.broken ? err('storage-failed') : ok(database.saved)),
    saveWanted: async (next) => {
      if (database.broken) return err('storage-failed');
      database.saved = next ? 'on' : 'off';
      database.onSave();
      return ok(undefined);
    },
    clearWanted: async () => {
      if (database.broken || database.keepsOff) return err('storage-failed');
      database.saved = null;
      database.onSave();
      return ok(undefined);
    },
  };

  // One run of flust, or one journey of the same run when it is given the bridge.
  function launch(bridge = createScreenTimeBridge(native), finishesTurningOff = false) {
    const shown: string[] = [];
    const steps: string[] = [];
    const filter = createScreenTimeFilter({
      bridge,
      repository,
      finishesTurningOff,
      onChange: () => void shown.push(view()),
      onProgress: () => void steps.push(filter.progress()),
    });
    const view = () => {
      const now = filterView(filter.status());
      if (now.state === 'unconfirmed') return now.held ? 'unconfirmed held' : now.state;
      if (now.state === 'off' && now.held === true) return 'off held';
      return now.state === 'inactive' ? `inactive ${now.reason}` : now.state;
    };
    const stop = filter.start();
    const enable = (disclosed = true) =>
      filter.enable({ youtubeStrict: false, disclosed, systemScreen: (task) => task() });
    const finish = () => filter.finishTurningOff((task) => task());
    // An erase clears the store through the same bridge.
    return { bridge, filter, view, shown, steps, stop, enable, finish };
  }

  return { phone, database, launch };
}

const pass = (ms: number) => jest.advanceTimersByTimeAsync(ms);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('at launch', () => {
  it('knows nothing until Screen Time has answered', async () => {
    const { launch } = createPhone();
    const { view } = launch();
    expect(view()).toBe('checking');
    await pass(0);
    expect(view()).toBe('off');
  });

  it.each([
    [{ ...HELD }, 'on', 'on'],
    [{ ...HELD, policy: 'other' }, 'on', 'on'],
    [{ ...HELD, policy: 'none' }, null, 'off'],
    [{ authorization: 'not-determined', policy: 'none' }, null, 'off'],
    [{ ...HELD, policy: 'none' }, 'on', 'inactive removed'],
    [{ ...HELD, authorization: 'denied' }, 'on', 'inactive screen-time'],
    [{ ...HELD, authorization: 'not-determined' }, 'on', 'unconfirmed held'],
    [{ ...HELD, authorization: 'not-determined' }, null, 'unconfirmed held'],
    [{ ...HELD, authorization: 'unknown' }, 'on', 'unconfirmed held'],
    [{ authorization: 'not-determined', policy: 'none' }, 'on', 'unconfirmed'],
    [{ ...HELD, authorization: 'denied' }, null, 'off'],
    [{ ...HELD }, 'off', 'on'],
    [{ ...HELD, authorization: 'not-determined' }, 'off', 'unconfirmed-off'],
    [{ ...HELD, authorization: 'unknown' }, 'off', 'unconfirmed-off'],
    [{ ...HELD, authorization: 'denied' }, 'off', 'off held'],
    [{ authorization: 'not-determined', policy: 'none' }, 'off', 'off'],
  ] as const)('shows %j, saved %s, as %s, and never asks', async (state, saved, expected) => {
    const { phone, launch } = createPhone(state, saved);
    const { view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe(expected);
    expect(new Set(phone.calls)).toEqual(new Set(['getState']));
    expect(phone.policy).toBe(state.policy);
  });

  it('gives no alarm when the authorization settles late', async () => {
    const { phone, launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
    const { view, shown } = launch();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(view()).toBe('checking');

    phone.giveAccess({ seen: 'at-once' });
    await pass(DOUBT_STEP_MS);
    expect(view()).toBe('on');
    expect(shown).toEqual(['on']);
  });

  it('says that it cannot tell when Screen Time does not answer, and reads again when asked', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    phone.broken = { getState: 'unavailable' };
    const { filter, view } = launch();
    await pass(0);
    expect(view()).toBe('unknown');

    phone.broken = {};
    filter.check();
    await pass(0);
    expect(view()).toBe('on');
  });

  it('shows that it checks again when the person asks, then what it found, even the same', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    phone.broken = { getState: 'unavailable' };
    const { filter, view, shown } = launch();
    await pass(0);
    filter.checkAgain();
    expect(view()).toBe('checking');
    await pass(0);
    expect(shown).toEqual(['unknown', 'checking', 'unknown']);
  });

  it('cannot tell a filter removed from one turned off when the database cannot be read', async () => {
    const { database, launch } = createPhone({ ...HELD, policy: 'none' });
    database.broken = true;
    const { view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('unknown');
  });
});

describe('while flust is open', () => {
  it('shows a filter removed in the Settings once it is sure, without flickering', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, view, shown } = launch();
    await pass(0);

    phone.removeAccess({ seen: 'at-once' });
    filter.check();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(view()).toBe('on');
    await pass(DOUBT_STEP_MS);
    expect(view()).toBe('inactive screen-time');
    expect(shown).toEqual(['on', 'inactive screen-time']);
  });

  // Taking the access away must not be a way around the wait.
  it('stays wanted while the access is denied', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    await pass(0);
    phone.removeAccess({ seen: 'at-once' });
    filter.check();
    await pass(CERTAIN_MS);
    expect(view()).toBe('inactive screen-time');
    expect(database.saved).toBe('on');

    phone.giveAccess({ seen: 'at-once' });
    filter.check();
    await pass(0);
    expect(view()).toBe('on');
  });

  it('is as slow to say that it can no longer confirm the filter', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, view, shown } = launch();
    await pass(0);
    phone.authorization = 'unknown';
    filter.check();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(new Set(shown)).toEqual(new Set(['on']));
    await pass(DOUBT_STEP_MS);
    expect(view()).toBe('unconfirmed held');
  });

  it('shows at once that it is back', async () => {
    const { phone, launch } = createPhone({ ...HELD, authorization: 'denied' }, 'on');
    const { filter, view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('inactive screen-time');

    phone.giveAccess({ seen: 'at-once' });
    filter.check();
    await pass(0);
    expect(view()).toBe('on');
  });

  it('keeps what it showed when Screen Time misses one answer', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, shown } = launch();
    await pass(0);
    phone.broken = { getState: 'unavailable' };
    filter.check();
    await pass(0);
    phone.broken = {};
    await pass(CERTAIN_MS);
    expect(new Set(shown)).toEqual(new Set(['on']));
  });

  it('says that it cannot tell once Screen Time has missed every answer', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    await pass(0);
    phone.broken = { getState: 'unavailable' };
    filter.check();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(view()).toBe('on');
    await pass(DOUBT_STEP_MS);
    expect(view()).toBe('unknown');
  });

  it.each([
    ['at launch', false],
    ['when the person asks again', true],
  ])('goes on doubting when one of the readings fails, %s', async (_, again) => {
    const { phone, launch } = createPhone({ ...HELD, authorization: 'denied' }, 'on');
    const { filter, view, shown } = launch();
    await pass(again ? CERTAIN_MS : 0);
    if (again) filter.checkAgain();
    await pass(0);
    shown.length = 0;
    phone.broken = { getState: 'unavailable' };
    await pass(DOUBT_STEP_MS);
    phone.broken = {};
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(view()).toBe('inactive screen-time');
    expect(shown).toEqual(['inactive screen-time']);
  });

  it('doubts as long the second time', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    await pass(0);
    for (let time = 0; time < 2; time += 1) {
      phone.removeAccess({ seen: 'at-once' });
      filter.check();
      await pass(CERTAIN_MS - DOUBT_STEP_MS);
      expect(view()).toBe('on');
      await pass(DOUBT_STEP_MS);
      expect(view()).toBe('inactive screen-time');

      phone.giveAccess({ seen: 'at-once' });
      filter.check();
      await pass(0);
      expect(view()).toBe('on');
    }
  });

  it.each([
    ['ends', {}],
    ['fails', { getState: 'unavailable' }],
  ] as const)('shows and saves nothing of a read that %s once stopped', async (_, broken) => {
    const { phone, database, launch } = createPhone(HELD);
    const release = hold(phone, 'getState');
    const { view, shown, stop } = launch();
    await pass(0);
    stop();
    phone.broken = broken;
    release();
    await pass(CERTAIN_MS);
    expect(view()).toBe('checking');
    expect(shown).toEqual([]);
    expect(database.saved).toBeNull();
  });

  it('shows nothing when it is stopped while it saves', async () => {
    const { database, launch } = createPhone(HELD);
    const { shown, stop } = launch();
    database.onSave = stop;
    await pass(CERTAIN_MS);
    expect(database.saved).toBe('on');
    expect(shown).toEqual([]);
  });

  it('stops reading once stopped', async () => {
    const { phone, launch } = createPhone({ ...HELD, policy: 'none' }, 'on');
    const { filter, shown, stop } = launch();
    await pass(0);
    stop();
    phone.calls.length = 0;
    shown.length = 0;
    filter.check();
    filter.checkAgain();
    await pass(CERTAIN_MS);
    expect(phone.calls).toEqual([]);
    expect(shown).toEqual([]);
  });
});

// After an erase that could not clear it, or the restore of a backup.
describe('a filter that the database says nothing of', () => {
  it('shows as on, becomes wanted, and is never cleared', async () => {
    const { phone, database, launch } = createPhone(HELD);
    const { view } = launch();
    await pass(0);
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
    expect(phone.calls).toEqual(['getState']);

    phone.policy = 'none';
    const next = launch();
    await pass(CERTAIN_MS);
    expect(next.view()).toBe('inactive removed');
  });

  it('is not taken for one that is wanted while the access is denied, then is once it is back', async () => {
    const { phone, database, launch } = createPhone({ ...HELD, authorization: 'denied' });
    const { filter, view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('off');
    expect(database.saved).toBeNull();
    expect(phone.policy).toBe('current');

    phone.giveAccess({ seen: 'at-once' });
    filter.check();
    await pass(0);
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  // The first reading of each launch says not determined, as Apple documents.
  it('is not taken for one that is wanted before the access has settled as denied', async () => {
    const { phone, database, launch } = createPhone({ ...HELD, authorization: 'not-determined' });
    const { view } = launch();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(database.saved).toBeNull();
    phone.removeAccess({ seen: 'at-once' });
    await pass(CERTAIN_MS);
    expect(view()).toBe('off');
    expect(database.saved).toBeNull();
  });

  it('is not taken for one that is wanted when the choice cannot be read and the access cannot be told', async () => {
    const { database, launch } = createPhone({ ...HELD, authorization: 'not-determined' });
    database.broken = true;
    const { view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('unknown');
  });

  it('shows as on even when that cannot be saved', async () => {
    const { database, launch } = createPhone(HELD);
    database.broken = true;
    const { view } = launch();
    await pass(0);
    expect(view()).toBe('on');
  });
});

// A restore replaces the database and leaves Apple's store: clearing the filter then would be a way
// around the wait.
describe('the restore of a backup', () => {
  it.each([
    ['taken with the filter on', true],
    ['taken with the filter off', false],
  ])('keeps the filter on (%s), wanted by the restored database', async (_, wantedBefore) => {
    const fake = createFakeStorage();
    const storage = unwrap(await openStorage(fake.deps));
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));
    unwrap(await storage.filter.saveWanted(wantedBefore));
    const backup = unwrap(await storage.backup.snapshot(Date.UTC(2026, 11, 12)));
    unwrap(await storage.filter.saveWanted(true));
    unwrap(await prepareRestore(fake.deps, storage, backup, MIGRATIONS));
    await storage.close();
    await commitRestore(fake.deps.files);

    const restored = unwrap(await openStorage(fake.deps));
    expect(await restored.filter.loadWanted()).toEqual(ok(null));
    const { phone, native } = createFakeScreenTime(HELD);
    const filter = createScreenTimeFilter({
      bridge: createScreenTimeBridge(native),
      repository: restored.filter,
      onChange: () => undefined,
      onProgress: () => undefined,
    });
    filter.start();
    await pass(CERTAIN_MS);
    expect(filterView(filter.status())).toEqual({ state: 'on' });
    expect(await restored.filter.loadWanted()).toEqual(ok('on'));
    expect(phone.calls).toEqual(['getState']);
  });
});

describe('turning on', () => {
  it('asks for nothing before the person has read what it does', async () => {
    const { phone, launch } = createPhone();
    const { enable } = launch();
    expect(await enable(false)).toBe('needs-disclosure');
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(phone.calls).not.toContain('turnOn');
  });

  it('asks, then turns on, one call after the other, then reads again', async () => {
    const { phone, database, launch } = createPhone();
    const { enable, view } = launch();
    await pass(0);
    phone.calls.length = 0;
    expect(await enable()).toBe('started');
    expect(phone.calls).toEqual(['getState', 'requestAuthorization', 'turnOn', 'getState']);
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  it('says how far it is, and takes no other request meanwhile', async () => {
    const { phone, launch } = createPhone();
    const { enable, finish, steps } = launch();
    await pass(0);
    const release = hold(phone, 'requestAuthorization');
    const outcome = enable();
    expect(await enable()).toBe('canceled');
    await pass(ASKING_SHOWN_MS - 1);
    expect(steps).toEqual(['working']);
    await pass(1);
    expect(steps).toEqual(['working', 'waiting']);
    expect(await enable()).toBe('canceled');
    expect(await finish()).toBeNull();

    release();
    expect(await outcome).toBe('started');
    expect(steps).toEqual(['working', 'waiting', 'working', 'idle']);
    expect(phone.calls.filter((call) => call === 'requestAuthorization')).toHaveLength(1);
  });

  it('is not waiting for an answer that came at once', async () => {
    const { phone, launch } = createPhone();
    phone.requestSettlesAfter = 2 * ASKING_SHOWN_MS;
    const { enable, steps } = launch();
    const outcome = enable();
    await pass(3 * ASKING_SHOWN_MS);
    expect(await outcome).toBe('started');
    expect(steps).toEqual(['working', 'idle']);
  });

  it('says nothing when the person closes the dialog', async () => {
    const { phone, database, launch } = createPhone();
    phone.broken = { requestAuthorization: 'canceled' };
    const { enable, view } = launch();
    expect(await enable()).toBe('canceled');
    expect(view()).toBe('off');
    expect(database.saved).toBeNull();
    expect(phone.calls).not.toContain('turnOn');
  });

  it('says that the access is missing when it is refused', async () => {
    const { phone, launch } = createPhone();
    phone.answers = 'refuse';
    const { enable } = launch();
    expect(await enable()).toBe('not-authorized');
    expect(phone.calls).not.toContain('turnOn');
  });

  it.each(['no-passcode', 'no-account', 'offline', 'restricted', 'conflict'] as const)(
    'gives the reason %s',
    async (code) => {
      const { phone, launch } = createPhone();
      phone.broken = { requestAuthorization: code };
      expect(await launch().enable()).toBe(code);
    },
  );

  it('does not take a failure for a filter that is off', async () => {
    const { phone, launch } = createPhone({ ...HELD, policy: 'other' }, 'on');
    phone.broken = { turnOn: 'not-restored' };
    const { enable, view } = launch();
    expect(await enable()).toBe('started');
    expect(view()).toBe('on');
  });

  it('fails, off, when nothing was applied', async () => {
    const { phone, database, launch } = createPhone();
    phone.broken = { turnOn: 'not-applied' };
    const { enable, view } = launch();
    expect(await enable()).toBe('unavailable');
    expect(view()).toBe('off');
    expect(database.saved).toBeNull();
  });

  it('stays wanted, and inactive, when the store refuses to take back a filter it lost', async () => {
    const { phone, database, launch } = createPhone({ ...HELD, policy: 'none' }, 'on');
    phone.broken = { turnOn: 'not-applied' };
    const { enable, view } = launch();
    expect(await enable()).toBe('unavailable');
    expect(view()).toBe('inactive removed');
    expect(database.saved).toBe('on');
  });

  it('says that it does not know when it cannot read what it turned on', async () => {
    const { phone, launch } = createPhone();
    const release = hold(phone, 'turnOn');
    const { enable, view } = launch();
    const outcome = enable();
    await pass(0);
    phone.broken = { getState: 'unavailable' };
    release();
    expect(await outcome).toBe('unknown');
    expect(view()).toBe('unknown');
    expect(phone.policy).toBe('current');
  });

  it('turns on again, with no dialog, a filter whose access could not be confirmed', async () => {
    const { phone, launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
    const { enable, view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('unconfirmed held');
    expect(await enable()).toBe('started');
    expect(phone.dialogs).toBe(0);
    expect(view()).toBe('on');
  });

  it('does not say that the access is missing when the request leaves the status as it was', async () => {
    const { phone, launch } = createPhone();
    const { bridge, enable, view } = launch();
    jest.spyOn(bridge, 'request').mockResolvedValue(ok('not-determined'));
    const outcome = enable();
    await pass(CERTAIN_MS);
    expect(await outcome).toBe('unavailable');
    expect(phone.calls).not.toContain('turnOn');
    expect(view()).toBe('off');
  });

  // Not documented: Apple says only that a request that succeeds sets the status.
  it('waits for the status of an accepted request that settles late, then turns on', async () => {
    const { phone, launch } = createPhone();
    phone.requestSettlesAfter = CERTAIN_MS - DOUBT_STEP_MS / 2;
    const { enable, view } = launch();
    const outcome = enable();
    await pass(CERTAIN_MS);
    expect(await outcome).toBe('started');
    expect(phone.dialogs).toBe(1);
    expect(view()).toBe('on');
  });

  it('turns nothing on when it is stopped while the status settles', async () => {
    const { phone, launch } = createPhone();
    phone.requestSettlesAfter = DOUBT_STEP_MS;
    const { enable, stop } = launch();
    const outcome = enable();
    await pass(DOUBT_STEP_MS / 2);
    stop();
    await pass(CERTAIN_MS);
    expect(await outcome).toBe('canceled');
    expect(phone.calls).not.toContain('turnOn');
  });

  // Not documented: an access removed in the Settings that still reads as approved, with a store
  // that takes the filter. flust cannot see it before the status follows.
  it('is on until the status follows, when the access goes as it turns on', async () => {
    const { phone, launch } = createPhone({ ...HELD, policy: 'none' });
    phone.withoutAccess.writes = true;
    const { enable, view, filter } = launch();
    const release = hold(phone, 'turnOn');
    const outcome = enable();
    await pass(0);
    phone.removeAccess({ seen: 'next-launch' });
    release();
    expect(await outcome).toBe('started');
    expect(view()).toBe('on');

    phone.authorization = 'denied';
    filter.check();
    await pass(CERTAIN_MS);
    expect(view()).toBe('inactive screen-time');
  });

  it('is wanted as soon as it is on, before it is read again', async () => {
    const { phone, database, launch } = createPhone();
    const release = hold(phone, 'turnOn');
    const { enable, stop } = launch();
    const outcome = enable();
    await pass(0);
    const reading = hold(phone, 'getState');
    release();
    await pass(0);
    expect(database.saved).toBe('on');
    stop();
    reading();
    expect(await outcome).toBe('canceled');
  });

  it('is not wanted when everything is erased while it turns on', async () => {
    const { phone, database, launch } = createPhone();
    const release = hold(phone, 'turnOn');
    const { enable, stop } = launch();
    const outcome = enable();
    await pass(0);
    stop();
    release();
    expect(await outcome).toBe('canceled');
    expect(database.saved).toBeNull();
  });

  it('asks for nothing when it is stopped while it reads first', async () => {
    const { phone, launch } = createPhone();
    const { enable, shown, stop } = launch();
    await pass(0);
    shown.length = 0;
    const release = hold(phone, 'getState');
    const outcome = enable();
    await pass(0);
    stop();
    phone.broken = { getState: 'unavailable' };
    release();
    expect(await outcome).toBe('canceled');
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(shown).toEqual([]);
  });

  // Which of a failure and "flust cannot tell" the person reads.
  it.each([
    ['the request failed', { requestAuthorization: 'unavailable' }, 'unavailable'],
    ['the store refused', { turnOn: 'not-applied' }, 'unknown'],
    ['there is something to do about it', { turnOn: 'conflict' }, 'conflict'],
  ] as const)('answers when %s and nothing can be read (%j)', async (_, broken, expected) => {
    const { phone, launch } = createPhone();
    const { enable, view } = launch();
    await pass(0);
    const release = hold(phone, 'requestAuthorization');
    const outcome = enable();
    await pass(0);
    phone.broken = { ...broken, getState: 'unavailable' };
    release();
    expect(await outcome).toBe(expected);
    expect(view()).toBe('unknown');
  });

  it.each([
    ['held', 'current', 'unknown'],
    ['missing', 'none', 'unavailable'],
  ] as const)(
    'does not know, or fails, when the access can no longer be told and the filter is %s',
    async (_, policy, expected) => {
      const { phone, launch } = createPhone();
      const release = hold(phone, 'turnOn');
      const { bridge, enable } = launch();
      const outcome = enable();
      await pass(0);
      const read = jest.spyOn(bridge, 'read');
      read.mockResolvedValue({ authorization: 'unknown', policy });
      release();
      expect(await outcome).toBe(expected);
    },
  );

  // The module may finish after flust has given up on it.
  it('does not say that it failed when the answer is late and the state cannot be told', async () => {
    const { phone, launch } = createPhone();
    phone.late = { turnOn: 2 * STEP_LIMIT_MS + 1000 };
    const { enable, view, filter } = launch();
    const outcome = enable();
    await pass(3 * STEP_LIMIT_MS);
    expect(await outcome).toBe('unknown');
    expect(view()).toBe('unknown');
    filter.check();
    await pass(0);
    expect(view()).toBe('on');
  });

  // Otherwise "Check access" would then clear, with no wait, a filter just turned on.
  describe('after a turning off', () => {
    const OFF = { authorization: 'not-determined', policy: 'none' } as const;

    async function expectTheWaitAfterARelaunch(made: ReturnType<typeof createPhone>) {
      const { phone, database, launch } = made;
      phone.authorization = 'not-determined';
      phone.broken = {};
      const { finish, view } = launch();
      await pass(CERTAIN_MS);
      expect(phone.policy).toBe('current');
      expect(view()).toBe('unconfirmed held');
      expect(database.saved).toBe('on');
      phone.calls.length = 0;
      await finish();
      expect(phone.calls).toEqual([]);
    }

    it('takes the wait when Apple applies it after the limit, then flust restarts', async () => {
      const made = createPhone(OFF, 'off');
      made.phone.late = { turnOn: STEP_LIMIT_MS + 1000 };
      const { enable, stop } = made.launch();
      const outcome = enable();
      await pass(STEP_LIMIT_MS);
      expect(made.phone.policy).toBe('none');
      stop();
      await pass(STEP_LIMIT_MS);
      await outcome;
      made.phone.late = {};
      await expectTheWaitAfterARelaunch(made);
    });

    it('takes the wait when flust is killed between turning it on and saving it', async () => {
      const made = createPhone(OFF, 'off');
      const { bridge, enable, stop } = made.launch();
      const turnOn = bridge.turnOn;
      jest.spyOn(bridge, 'turnOn').mockImplementation(async () => {
        const applied = await turnOn();
        stop();
        return applied;
      });
      expect(await enable()).toBe('canceled');
      expect(made.database.saved).toBeNull();
      await expectTheWaitAfterARelaunch(made);
    });

    it('does not turn on, and says that it could not, when it cannot forget it', async () => {
      const { phone, database, launch } = createPhone(OFF, 'off');
      database.keepsOff = true;
      const { enable, view } = launch();
      expect(await enable()).toBe('unavailable');
      expect(phone.calls).not.toContain('turnOn');
      expect(database.saved).toBe('off');
      expect(view()).toBe('off');
    });

    it('does not turn on when it cannot read whether there was one', async () => {
      const { phone, database, launch } = createPhone(OFF, 'off');
      database.broken = true;
      expect(await launch().enable()).toBe('unavailable');
      expect(phone.calls).not.toContain('turnOn');
    });

    it('does not turn on when everything is erased while it forgets it', async () => {
      const { phone, database, launch } = createPhone(OFF, 'off');
      const { enable, stop } = launch();
      database.onSave = stop;
      expect(await enable()).toBe('canceled');
      expect(phone.calls).not.toContain('turnOn');
    });

    // "Check access" would have nothing left to finish.
    it('leaves no doubt about a turning off it forgot, when the store then refuses it', async () => {
      const { phone, launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
      const { bridge, filter, enable, view } = launch();
      await filter.weaken('filter');
      expect(view()).toBe('unconfirmed-off');
      phone.broken = { turnOn: 'not-applied' };
      const release = hold(phone, 'turnOn');
      const outcome = enable();
      await pass(0);
      const empty = { authorization: 'unknown', policy: 'none' } as const;
      jest.spyOn(bridge, 'read').mockResolvedValue(empty);
      release();
      expect(await outcome).toBe('unavailable');
      expect(view()).toBe('off');
    });

    it('keeps the doubt about it when it cannot forget it', async () => {
      const { database, launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
      const { bridge, filter, enable, view } = launch();
      await filter.weaken('filter');
      database.keepsOff = true;
      const empty = { authorization: 'unknown', policy: 'none' } as const;
      jest.spyOn(bridge, 'read').mockResolvedValue(empty);
      expect(await enable()).toBe('unavailable');
      expect(view()).toBe('unconfirmed-off');
    });

    it('ends as off when the store really refuses it', async () => {
      const { phone, launch } = createPhone(OFF, 'off');
      phone.broken = { turnOn: 'not-applied' };
      const { enable, view } = launch();
      expect(await enable()).toBe('unavailable');
      expect(view()).toBe('off');
      phone.authorization = 'not-determined';
      const next = launch();
      await pass(CERTAIN_MS);
      expect(next.view()).toBe('off');
    });
  });

  it('gives the failure when it cannot read the filter after it either', async () => {
    const { phone, launch } = createPhone();
    const release = hold(phone, 'requestAuthorization');
    const { enable, view } = launch();
    const outcome = enable();
    await pass(0);
    phone.broken = { requestAuthorization: 'offline', getState: 'unavailable' };
    release();
    expect(await outcome).toBe('offline');
    expect(view()).toBe('unknown');
  });

  it('waits for the turning off that runs', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    const { filter, view, enable } = launch();
    await pass(0);
    phone.calls.length = 0;
    const release = hold(phone, 'turnOff');
    const off = filter.weaken('filter');
    const on = enable();
    await pass(0);
    expect(phone.calls).toEqual(['turnOff']);
    release();
    expect(await off).toBe('off');
    expect(await on).toBe('started');
    expect(phone.calls).toEqual([
      'turnOff',
      'getState',
      'getState',
      'requestAuthorization',
      'turnOn',
      'getState',
    ]);
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  describe('when the person takes the wish back before the answer', () => {
    async function waiting(state: Partial<ScreenTimeState> = {}) {
      const { phone, database, launch } = createPhone(state);
      const run = launch();
      await pass(CERTAIN_MS);
      const answer = hold(phone, 'requestAuthorization');
      const outcome = run.enable();
      await pass(ASKING_SHOWN_MS);
      expect(run.filter.progress()).toBe('waiting');
      const count = (name: string) => phone.calls.filter((call) => call === name).length;
      return { ...run, phone, database, answer, outcome, count };
    }

    it.each([
      ['given with no dialog', { access: 'given' }, 0],
      ['given in a dialog that shows later', { answers: 'allow' }, 1],
      ['refused', { answers: 'close' }, 1],
    ] as const)('stays off when the access is %s', async (_, set, dialogs) => {
      const { phone, database, filter, view, shown, answer, outcome } = await waiting();
      Object.assign(phone, set);
      expect(filter.withdraw()).toBe(true);
      // At once: the switch can be used, although Apple's request still runs.
      expect(await outcome).toBe('canceled');
      expect(filter.progress()).toBe('idle');
      shown.length = 0;

      answer();
      await pass(CERTAIN_MS);
      expect(shown).toEqual([]);
      filter.check();
      await pass(CERTAIN_MS);
      expect(view()).toBe('off');
      expect(phone.dialogs).toBe(dialogs);
      expect(phone.calls).not.toContain('turnOn');
      expect(phone.policy).toBe('none');
      expect(database.saved).toBeNull();
    });

    it('turns on once for a new wish, which shares the answer', async () => {
      const { phone, database, filter, enable, answer, outcome, count } = await waiting();
      filter.withdraw();
      expect(await outcome).toBe('canceled');
      const again = enable();
      await pass(ASKING_SHOWN_MS);
      expect(filter.progress()).toBe('waiting');

      answer();
      expect(await again).toBe('started');
      expect(filter.progress()).toBe('idle');
      await pass(CERTAIN_MS);
      expect([count('requestAuthorization'), count('turnOn'), phone.dialogs]).toEqual([1, 1, 1]);
      expect(database.saved).toBe('on');
    });

    it('stays off when the new wish is taken back too', async () => {
      const { phone, filter, enable, answer } = await waiting();
      filter.withdraw();
      await pass(0);
      const again = enable();
      await pass(ASKING_SHOWN_MS);
      expect(filter.withdraw()).toBe(true);
      expect(await again).toBe('canceled');
      answer();
      await pass(CERTAIN_MS);
      expect(phone.calls).not.toContain('turnOn');
    });

    it('stays off when the answer comes at the same instant', async () => {
      const { phone, filter, answer, outcome } = await waiting();
      answer();
      expect(filter.withdraw()).toBe(true);
      expect(await outcome).toBe('canceled');
      await pass(CERTAIN_MS);
      expect(phone.policy).toBe('none');
    });

    // A tap cannot come between these steps: only the promise is checked, whatever their order.
    it('does what it said at every step after the answer', async () => {
      const said = new Set<boolean>();
      for (let steps = 0; steps < 40; steps += 1) {
        const { phone, filter, answer, outcome } = await waiting();
        const applied = hold(phone, 'turnOn');
        answer();
        for (let step = 0; step < steps; step += 1) await Promise.resolve();
        const off = filter.withdraw();
        said.add(off);
        applied();
        const ended = [steps, await outcome, phone.policy];
        expect(ended).toEqual(off ? [steps, 'canceled', 'none'] : [steps, 'started', 'current']);
      }
      expect(said).toEqual(new Set([true, false]));
    });

    it('is refused during the first second, and the wish stays', async () => {
      const { phone, launch } = createPhone();
      const { filter, enable } = launch();
      await pass(0);
      const answer = hold(phone, 'requestAuthorization');
      const outcome = enable();
      await pass(ASKING_SHOWN_MS - 1);
      expect(phone.calls).toContain('requestAuthorization');
      expect(filter.withdraw()).toBe(false);
      await pass(1);
      expect(filter.progress()).toBe('waiting');
      answer();
      expect(await outcome).toBe('started');
    });

    describe('with the app lock on', () => {
      // The dialog may still show: leaving flust for it is not a departure.
      async function takenBack() {
        const { phone, launch } = createPhone();
        const { filter } = launch();
        await pass(0);
        let go: (activity: AppActivity) => void = () => undefined;
        const lock = createLockController(
          { settings: { enabled: true, delay: 0 }, locked: false },
          {
            now: Date.now,
            monotonicNow: Date.now,
            watchActivity: (listener) => {
              go = listener;
              return () => undefined;
            },
          },
          whenUnanswered,
          () => undefined,
        );
        lock.start();
        const answer = hold(phone, 'requestAuthorization');
        const outcome = filter.enable({
          youtubeStrict: false,
          disclosed: true,
          systemScreen: (task) => lock.withSystemScreen(task),
        });
        await pass(ASKING_SHOWN_MS);
        expect(filter.withdraw()).toBe(true);
        expect(await outcome).toBe('canceled');
        // Whether flust is covered when it is left, then in front and open again.
        const covers = () => {
          go('background');
          const covered = lock.status() === 'covered';
          go('foreground');
          lock.unlock();
          return covered;
        };
        return { lock, answer, covers };
      }

      it('still counts as a system screen until Apple answers', async () => {
        const { answer, covers } = await takenBack();
        expect(covers()).toBe(false);
        answer();
        await pass(0);
        expect(covers()).toBe(true);
      });

      it('stops counting after a while in front, and only once', async () => {
        const { lock, answer, covers } = await takenBack();
        await pass(UNANSWERED_MS - ASKING_SHOWN_MS - 1);
        expect(covers()).toBe(false);
        await pass(1);
        expect(covers()).toBe(true);
        answer();
        await pass(0);
        void lock.withSystemScreen(() => new Promise<never>(() => undefined));
        expect(covers()).toBe(false);
      });
    });

    it('says that it is too late once the answer is being applied, and turns on', async () => {
      const { phone, database, filter, answer, outcome } = await waiting();
      phone.requestSettlesAfter = DOUBT_STEP_MS;
      const applied = hold(phone, 'turnOn');
      answer();
      await pass(0);
      expect(filter.withdraw()).toBe(false);
      await pass(DOUBT_STEP_MS);
      expect(phone.calls).toContain('turnOn');
      expect(filter.withdraw()).toBe(false);
      applied();
      expect(await outcome).toBe('started');
      expect(filter.withdraw()).toBe(true);
      expect(database.saved).toBe('on');
    });

    // It was there before the wish: turning it off takes the wait, as at any other time.
    it('does not hide a filter that an erase left, once the access is given', async () => {
      const { phone, filter, view, answer } = await waiting({
        authorization: 'not-determined',
        policy: 'current',
      });
      filter.withdraw();
      answer();
      await pass(0);
      filter.check();
      await pass(CERTAIN_MS);
      expect(phone.calls).not.toContain('turnOn');
      expect(view()).toBe('on');
    });
  });

  describe('when everything is erased before the answer', () => {
    // The same process, so the next journey has the same bridge.
    async function eraseWhileAsking() {
      const { phone, database, launch } = createPhone();
      const { bridge, shown, stop, enable } = launch();
      await pass(0);
      const answer = hold(phone, 'requestAuthorization');
      const outcome = enable();
      await pass(0);
      stop();
      shown.length = 0;
      const erased = await bridge.turnOff();
      return { phone, database, launch, bridge, shown, outcome, answer, erased };
    }

    it('clears the store without waiting for it', async () => {
      const { phone, erased } = await eraseWhileAsking();
      expect(erased).toEqual(ok(undefined));
      expect(phone.calls.slice(-2)).toEqual(['requestAuthorization', 'turnOff']);
    });

    it('turns nothing on in the next journey when the access is given late', async () => {
      const { phone, database, launch, bridge, shown, outcome, answer } = await eraseWhileAsking();
      const next = launch(bridge);
      await pass(CERTAIN_MS);
      expect(next.view()).toBe('off');
      phone.calls.length = 0;

      answer();
      expect(await outcome).toBe('canceled');
      await pass(CERTAIN_MS);
      expect(phone.authorization).toBe('approved');
      expect(phone.calls).toEqual([]);
      expect(phone.policy).toBe('none');
      expect(shown).toEqual([]);

      next.filter.check();
      await pass(CERTAIN_MS);
      expect(next.view()).toBe('off');
      expect(database.saved).toBeNull();
    });

    it('turns on in the next journey, if asked there too, with the same answer', async () => {
      const { phone, database, launch, bridge, outcome, answer } = await eraseWhileAsking();
      const next = launch(bridge);
      const again = next.enable();
      await pass(CERTAIN_MS);
      expect(next.filter.progress()).toBe('waiting');
      expect(phone.policy).toBe('none');

      answer();
      expect(await outcome).toBe('canceled');
      expect(await again).toBe('started');
      expect(phone.dialogs).toBe(1);
      expect(database.saved).toBe('on');
    });

    // No journey asks for the access without a tap.
    it('shows no other dialog after a refusal, even when the next journey is erased too', async () => {
      const { phone, launch, bridge, answer } = await eraseWhileAsking();
      const next = launch(bridge);
      const again = next.enable();
      await pass(0);
      next.stop();
      phone.answers = 'close';

      answer();
      expect(await again).toBe('canceled');
      await pass(CERTAIN_MS);
      expect(phone.dialogs).toBe(1);
    });
  });

  it('asks for nothing when everything is erased before its turn', async () => {
    const { phone, launch } = createPhone();
    const { stop, enable } = launch();
    const outcome = enable();
    stop();
    expect(await outcome).toBe('canceled');
    expect(phone.calls).not.toContain('requestAuthorization');
  });

  it('shows no dialog while Screen Time does not answer', async () => {
    const { phone, launch } = createPhone();
    phone.broken = { getState: 'never' };
    const { enable } = launch();
    const outcome = enable();
    await pass(3 * STEP_LIMIT_MS);
    expect(await outcome).toBe('unavailable');
    expect(phone.calls).not.toContain('requestAuthorization');
  });
});

describe('turning off', () => {
  it('clears the store and no longer wants it', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    await pass(0);
    expect(await filter.weaken('filter')).toBe('off');
    expect(phone.policy).toBe('none');
    expect(database.saved).toBe('off');
    expect(view()).toBe('off');
  });

  it('stays on, and wanted, when the store keeps it', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    phone.broken = { turnOff: 'not-cleared' };
    const { filter, view } = launch();
    expect(await filter.weaken('filter')).toBe('kept');
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  it.each([
    ['cleared', null],
    ['not cleared', 'not-cleared'],
  ] as const)('is not confirmed when it cannot read a store %s', async (_, code) => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    await pass(0);
    phone.broken = { turnOff: code, getState: 'unavailable' };
    expect(await filter.weaken('filter')).toBe('unknown');
    expect(view()).toBe('unknown');
  });

  it('clears nothing when everything is erased while it saves', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    const { filter, shown, stop } = launch();
    await pass(0);
    database.onSave = stop;
    expect(await filter.weaken('filter')).toBe('unknown');
    expect(phone.calls).not.toContain('turnOff');
    expect(shown).toEqual(['on']);
  });

  it('clears and shows nothing when everything is erased first', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { filter, shown, stop } = launch();
    await pass(0);
    const outcome = filter.weaken('filter');
    stop();
    expect(await outcome).toBe('unknown');
    expect(phone.calls).not.toContain('turnOff');
    expect(shown).toEqual(['on']);
  });

  it('clears nothing when the choice cannot be saved', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    database.broken = true;
    expect(await launch().filter.weaken('filter')).toBe('kept');
    expect(phone.calls).not.toContain('turnOff');
  });

  it('is on again at the next launch when flust is killed before the store is cleared', async () => {
    const { phone, database, launch } = createPhone(HELD, 'on');
    phone.broken = { turnOff: 'never' };
    const { filter, stop } = launch();
    void filter.weaken('filter');
    await pass(0);
    expect(database.saved).toBe('off');
    stop();

    phone.broken = {};
    const next = launch();
    await pass(0);
    expect(next.view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  it('is not undone by a check asked meanwhile', async () => {
    const { database, launch } = createPhone(HELD, 'on');
    const { filter, view } = launch();
    const off = filter.weaken('filter');
    filter.check();
    await off;
    await pass(CERTAIN_MS);
    expect(view()).toBe('off');
    expect(database.saved).toBe('off');
  });

  // The store may keep the filter without the access: turning it off would then never end.
  it('ends when the access is denied and the store keeps the filter', async () => {
    const { phone, database, launch } = createPhone({ ...HELD, authorization: 'denied' }, 'on');
    phone.withoutAccess.clears = false;
    const { filter, view } = launch();
    await pass(CERTAIN_MS);
    expect(view()).toBe('inactive screen-time');
    expect(await filter.weaken('filter')).toBe('off');
    expect(phone.policy).toBe('current');
    for (let time = 0; time < 2; time += 1) {
      filter.check();
      await pass(CERTAIN_MS);
      expect(view()).toBe('off held');
      expect(database.saved).toBe('off');
    }
  });

  // Without its access, flust may read as empty a store that is not.
  it.each([
    ['reads and does not clear', { reads: true, clears: false }],
    ['clears', { reads: true, clears: true }],
    ['neither reads nor clears', { reads: false, clears: false }],
  ])(
    'is not confirmed while the access cannot be told, with a store that it %s',
    async (_, without) => {
      const { phone, database, launch } = createPhone(
        { ...HELD, authorization: 'not-determined' },
        'on',
      );
      Object.assign(phone.withoutAccess, without);
      const { filter, view } = launch();
      expect(await filter.weaken('filter')).toBe('unknown');
      // For as long as this run lasts, and nothing takes it back as wanted.
      for (let time = 0; time < 2; time += 1) {
        expect(view()).toBe('unconfirmed-off');
        expect(database.saved).toBe('off');
        filter.check();
        await pass(CERTAIN_MS);
      }
      const next = launch();
      await pass(CERTAIN_MS);
      expect(next.view()).toBe(without.reads && !without.clears ? 'unconfirmed-off' : 'off');
      expect(database.saved).toBe('off');
    },
  );

  it('says at a launch that it cannot confirm it only once it is sure', async () => {
    const { launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'off');
    const { shown, view } = launch();
    await pass(CERTAIN_MS - DOUBT_STEP_MS);
    expect(shown).toEqual([]);
    expect(view()).toBe('checking');
    await pass(DOUBT_STEP_MS);
    expect(shown).toEqual(['unconfirmed-off']);
  });

  it('is confirmed once the access reads as approved and the store as empty', async () => {
    const { phone, launch } = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
    const { filter, view } = launch();
    await filter.weaken('filter');
    phone.giveAccess({ seen: 'at-once' });
    filter.check();
    await pass(0);
    expect(view()).toBe('off');
    phone.authorization = 'unknown';
    filter.check();
    await pass(CERTAIN_MS);
    expect(view()).toBe('off');
  });

  it('has no Strict YouTube to turn off', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    expect(await launch().filter.weaken('youtube')).toBe('kept');
    expect(phone.policy).toBe('current');
  });
});

// "Check access", once a confirmed request could not be confirmed to have turned the filter off.
describe('finishing a turning off', () => {
  async function turnedOffInDoubt() {
    const made = createPhone({ ...HELD, authorization: 'not-determined' }, 'on');
    Object.assign(made.phone.withoutAccess, { reads: false, clears: false });
    const run = made.launch();
    expect(await run.filter.weaken('filter')).toBe('unknown');
    expect(run.view()).toBe('unconfirmed-off');
    made.phone.calls.length = 0;
    return { ...made, ...run };
  }

  it('asks for the access, then clears the store, and never turns on', async () => {
    const { phone, database, finish, view } = await turnedOffInDoubt();
    expect(await finish()).toBeNull();
    expect(phone.calls).toEqual(['getState', 'requestAuthorization', 'turnOff', 'getState']);
    expect(phone.policy).toBe('none');
    expect(database.saved).toBe('off');
    expect(view()).toBe('off');
  });

  it('waits for a status that settles late', async () => {
    const { phone, finish, view } = await turnedOffInDoubt();
    phone.requestSettlesAfter = DOUBT_STEP_MS;
    const finished = finish();
    expect(view()).toBe('checking');
    await pass(CERTAIN_MS);
    await finished;
    expect(phone.policy).toBe('none');
    expect(view()).toBe('off');
  });

  it.each([
    ['closed', 'close', 'unconfirmed-off'],
    ['refused', 'refuse', 'off'],
  ] as const)('turns nothing on when the dialog is %s', async (_, answers, expected) => {
    const { phone, database, finish, view } = await turnedOffInDoubt();
    phone.access = 'removed';
    phone.answers = answers;
    expect(await finish()).toBeNull();
    expect(phone.dialogs).toBe(1);
    expect(phone.calls).not.toContain('turnOn');
    expect(phone.calls).not.toContain('turnOff');
    expect(view()).toBe(expected);
    expect(database.saved).toBe('off');
  });

  it('gives what the person can do about a request that failed', async () => {
    const { phone, finish, view } = await turnedOffInDoubt();
    phone.broken = { requestAuthorization: 'offline' };
    expect(await finish()).toBe('offline');
    phone.broken = { requestAuthorization: 'unavailable' };
    expect(await finish()).toBeNull();
    expect(view()).toBe('unconfirmed-off');
  });

  it('shows no dialog while Screen Time does not answer', async () => {
    const { phone, finish, view } = await turnedOffInDoubt();
    phone.broken = { getState: 'unavailable' };
    expect(await finish()).toBeNull();
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(view()).toBe('unknown');
  });

  it('says that the filter is still on, and wanted, when the store keeps it', async () => {
    const { phone, database, finish, view } = await turnedOffInDoubt();
    phone.broken = { turnOff: 'not-cleared' };
    await finish();
    expect(view()).toBe('on');
    expect(database.saved).toBe('on');
  });

  // Found on by a check asked before the tap: only a new request turns it off.
  it('clears nothing that became wanted again meanwhile', async () => {
    const { phone, filter, finish, view } = await turnedOffInDoubt();
    phone.giveAccess({ seen: 'at-once' });
    filter.check();
    await finish();
    expect(phone.calls).not.toContain('requestAuthorization');
    expect(phone.calls).not.toContain('turnOff');
    expect(view()).toBe('on');
  });

  it('does nothing in any other state', async () => {
    const { phone, launch } = createPhone(HELD, 'on');
    const { finish, view } = launch();
    await pass(0);
    phone.calls.length = 0;
    expect(await finish()).toBeNull();
    expect(phone.calls).toEqual([]);
    expect(view()).toBe('on');
  });

  it('shows no dialog when everything is erased while it reads first', async () => {
    const { phone, finish, stop } = await turnedOffInDoubt();
    const release = hold(phone, 'getState');
    const finished = finish();
    await pass(0);
    stop();
    release();
    await finished;
    expect(phone.calls).toEqual(['getState']);
  });

  it('clears nothing once stopped', async () => {
    const { phone, finish, stop } = await turnedOffInDoubt();
    const release = hold(phone, 'requestAuthorization');
    const finished = finish();
    await pass(0);
    stop();
    release();
    await finished;
    expect(phone.calls).toEqual(['getState', 'requestAuthorization']);
  });
});

// For the kept apps (docs/decisions/0077-keep-apps-on-iphone.md). Their journeys are in
// test/filter-journeys.test.tsx.
it('finishes nothing and saves nothing when it cannot read what was saved', async () => {
  const { phone, database, launch } = createPhone(HELD, 'off');
  database.broken = true;
  const { view, filter } = launch(undefined, true);
  await pass(CERTAIN_MS);
  expect(view()).toBe('unknown');
  expect(phone.calls).not.toContain('turnOff');
  database.broken = false;
  filter.check();
  await pass(0);
  expect(phone.policy).toBe('none');
  expect(view()).toBe('off');
  expect(database.saved).toBe('off');
});
