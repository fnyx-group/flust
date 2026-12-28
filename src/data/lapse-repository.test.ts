import { openStorage } from '@/data/open-storage';
import type { NewLapse } from '@/data/lapse-repository';
import { parseCustomText } from '@/domain/custom-text';
import { DEFAULT_PLAN, type Plan } from '@/domain/onboarding';
import { RANKS } from '@/domain/ranks';
import { err, ok } from '@/domain/result';
import { MS_PER_HOUR } from '@/domain/time';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';
import { DATABASE_NAME } from '@/data/storage-deps';

const START = Date.UTC(2026, 0, 1);
const NOW = START + 10 * 24 * MS_PER_HOUR;
const WALK: Plan = { trigger: 'stress', action: { kind: 'preset', id: 'walk-ten-minutes' } };
const CALL: Plan = {
  trigger: 'in-bed-at-night',
  action: { kind: 'custom', text: unwrap(parseCustomText('Call Sam')) },
};

function lapse(overrides: Partial<NewLapse> = {}): NewLapse {
  return { at: NOW, recordedAt: NOW, details: null, plan: null, ...overrides };
}

async function setUp(plans: readonly Plan[] = [DEFAULT_PLAN]) {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  unwrap(
    await storage.onboarding.complete({
      journey: journeyOf(START),
      reasons: [],
      riskMoments: ['stress'],
      plans,
      ...NO_PROTECTION_SETTINGS,
    }),
  );
  const rows = (sql: string) => fake.disk.query(DATABASE_NAME, sql);
  return { ...fake, storage, rows };
}

describe('lapse repository', () => {
  describe('record', () => {
    it('stores a skipped lapse with its time of logging and nothing else', async () => {
      const { storage, rows } = await setUp();
      const recorded = unwrap(await storage.lapses.record(lapse({ at: NOW - MS_PER_HOUR })));

      expect(recorded).toEqual({ id: 1, at: NOW - MS_PER_HOUR, recordedAt: NOW });
      expect(await storage.journey.load()).toEqual(ok(journeyOf(START, [NOW - MS_PER_HOUR])));
      expect(rows('SELECT * FROM lapse_detail')).toEqual([]);
      expect(await storage.lapses.latest()).toEqual(ok(recorded));
    });

    it('stores the place and the context', async () => {
      const { storage, rows } = await setUp();
      unwrap(
        await storage.lapses.record(
          lapse({ details: { place: 'bedroom', context: ['stress', 'tiredness'] } }),
        ),
      );

      expect(rows('SELECT * FROM lapse_detail')).toEqual([
        {
          lapse_id: 1,
          place_id: 'bedroom',
          context: '["stress","tiredness"]',
          previous_plan: null,
          new_plan: null,
          plan_id: null,
        },
      ]);
    });

    it('stores no detail when no question was answered', async () => {
      const { storage, rows } = await setUp();
      unwrap(await storage.lapses.record(lapse({ details: { place: null, context: [] } })));

      expect(rows('SELECT * FROM lapse_detail')).toEqual([]);
    });

    it('replaces the first plan and keeps the previous one with the lapse', async () => {
      const { storage, rows } = await setUp([DEFAULT_PLAN, CALL]);
      unwrap(await storage.lapses.record(lapse({ plan: WALK })));

      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK, CALL]);
      expect(rows('SELECT context, previous_plan, new_plan, plan_id FROM lapse_detail')).toEqual([
        {
          context: '[]',
          previous_plan: JSON.stringify(DEFAULT_PLAN),
          new_plan: JSON.stringify(WALK),
          plan_id: 1,
        },
      ]);
    });

    it('adds the plan when none is stored, with no previous plan', async () => {
      const { storage, rows } = await setUp([]);
      unwrap(await storage.lapses.record(lapse({ plan: CALL })));

      expect(unwrap(await storage.profile.load()).plans).toEqual([CALL]);
      expect(rows('SELECT previous_plan, new_plan, plan_id FROM lapse_detail')).toEqual([
        { previous_plan: null, new_plan: JSON.stringify(CALL), plan_id: 1 },
      ]);
    });

    // The screen may have shown another plan, for instance when it could not load the stored one.
    it('keeps the stored plan as the previous one, whatever the screen showed', async () => {
      const { storage, rows } = await setUp([CALL]);
      unwrap(await storage.lapses.record(lapse({ plan: WALK })));

      expect(rows('SELECT previous_plan, new_plan FROM lapse_detail')).toEqual([
        { previous_plan: JSON.stringify(CALL), new_plan: JSON.stringify(WALK) },
      ]);
    });

    it('stores no plan change when the plan given is the stored one', async () => {
      const { storage, rows } = await setUp([WALK]);
      unwrap(await storage.lapses.record(lapse({ plan: WALK })));

      expect(rows('SELECT * FROM lapse_detail')).toEqual([]);
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK]);
    });

    it('stores nothing when a write fails partway', async () => {
      const { storage, rawDatabase, rows } = await setUp();
      const raw = await rawDatabase();
      await raw.exec(`
        CREATE TRIGGER fail_on_plan BEFORE UPDATE ON plan
        BEGIN SELECT RAISE(ABORT, 'disk full'); END;
      `);
      await raw.close();

      expect(
        await storage.lapses.record(
          lapse({
            details: { place: 'work', context: [] },
            plan: WALK,
          }),
        ),
      ).toEqual(err('storage-failed'));
      expect(rows('SELECT * FROM lapse')).toEqual([]);
      expect(rows('SELECT * FROM lapse_detail')).toEqual([]);
      expect(unwrap(await storage.profile.load()).plans).toEqual([DEFAULT_PLAN]);
    });
  });

  // The rank shows as soon as the total reaches it, and is stored later, when its screen opens.
  describe('a lapse that lowers the total under a rank already reached', () => {
    const AT_TEN_DAYS = START + 10 * 24 * MS_PER_HOUR;
    const backdated = (now: number) =>
      lapse({ at: START + 6.5 * 24 * MS_PER_HOUR, recordedAt: now });

    it('stores the rank with the lapse', async () => {
      const { storage } = await setUp();
      // Seven days, of which the lapse takes one.
      const now = START + 7 * 24 * MS_PER_HOUR + MS_PER_HOUR;
      unwrap(await storage.lapses.record(backdated(now)));

      expect(unwrap(await storage.ranks.loadUnlocked()).sort()).toEqual([
        'apprentice',
        'initiate',
        'novice',
      ]);
    });

    it('stores no rank that the total still reaches', async () => {
      const { storage } = await setUp();
      unwrap(await storage.lapses.record(backdated(AT_TEN_DAYS)));

      expect(await storage.ranks.loadUnlocked()).toEqual(ok([]));
    });

    it('stores neither when the write fails', async () => {
      const { storage, rawDatabase, rows } = await setUp();
      const raw = await rawDatabase();
      await raw.exec(`
        CREATE TRIGGER fail_on_lapse BEFORE INSERT ON lapse
        BEGIN SELECT RAISE(ABORT, 'disk full'); END;
      `);
      await raw.close();
      const now = START + 7 * 24 * MS_PER_HOUR + MS_PER_HOUR;

      expect(await storage.lapses.record(backdated(now))).toEqual(err('storage-failed'));
      expect(rows('SELECT rank_id FROM unlocked_rank')).toEqual([]);
    });

    it('stores the yearly seal with the lapse', async () => {
      const { storage } = await setUp();
      unwrap(await storage.ranks.unlock(RANKS.map((rank) => rank.id)));
      const now = START + 730 * 24 * MS_PER_HOUR + MS_PER_HOUR;
      unwrap(await storage.lapses.record(lapse({ at: now - 2 * MS_PER_HOUR, recordedAt: now })));

      expect(await storage.ranks.loadAnnouncedSeal()).toEqual(ok(2));
    });
  });

  describe('undo', () => {
    it('removes the lapse and its detail, and puts the previous plan back', async () => {
      const { storage, rows } = await setUp();
      const recorded = unwrap(
        await storage.lapses.record(
          lapse({
            details: { place: 'bedroom', context: ['stress'] },
            plan: WALK,
          }),
        ),
      );

      expect(await storage.lapses.undo(recorded.id)).toEqual(ok(undefined));
      expect(await storage.journey.load()).toEqual(ok(journeyOf(START)));
      expect(rows('SELECT * FROM lapse_detail')).toEqual([]);
      expect(unwrap(await storage.profile.load()).plans).toEqual([DEFAULT_PLAN]);
      expect(await storage.lapses.latest()).toEqual(ok(null));
    });

    it('removes only the chosen lapse when two share the same time', async () => {
      const { storage, rows } = await setUp();
      const first = unwrap(
        await storage.lapses.record(lapse({ details: { place: 'work', context: [] } })),
      );
      const second = unwrap(
        await storage.lapses.record(lapse({ details: { place: 'bedroom', context: [] } })),
      );

      unwrap(await storage.lapses.undo(second.id));
      expect(await storage.journey.load()).toEqual(ok(journeyOf(START, [NOW])));
      expect(rows('SELECT lapse_id, place_id FROM lapse_detail')).toEqual([
        { lapse_id: first.id, place_id: 'work' },
      ]);
      expect(await storage.lapses.latest()).toEqual(ok(first));
    });

    it('removes the plan the lapse added when none was stored before', async () => {
      const { storage } = await setUp([]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: CALL })));
      unwrap(await storage.profile.savePlan(null, WALK));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK]);
    });

    it('keeps the plan the lapse added when it is the only one left', async () => {
      const { storage } = await setUp([]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: CALL })));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([CALL]);
    });

    it('removes the plan the lapse set when the previous one was added again since', async () => {
      const { storage } = await setUp([DEFAULT_PLAN]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      unwrap(await storage.profile.savePlan(null, DEFAULT_PLAN));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([DEFAULT_PLAN]);
    });

    it('puts the previous plan back when other plans were edited or added', async () => {
      const { storage } = await setUp([DEFAULT_PLAN, CALL]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      const [, second] = unwrap(await storage.profile.loadEntries()).plans;
      unwrap(await storage.profile.savePlan(second?.id ?? null, { ...CALL, trigger: 'boredom' }));
      const added: Plan = {
        trigger: 'weekend',
        action: { kind: 'preset', id: 'journal-three-lines' },
      };
      unwrap(await storage.profile.savePlan(null, added));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([
        DEFAULT_PLAN,
        { ...CALL, trigger: 'boredom' },
        added,
      ]);
    });

    it('keeps a plan removed after the lapse removed, and leaves the others alone', async () => {
      const { storage } = await setUp([DEFAULT_PLAN, CALL]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      const [first] = unwrap(await storage.profile.loadEntries()).plans;
      unwrap(await storage.profile.removePlan(first?.id ?? 0));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([CALL]);
    });

    // The plan that moves up once the first one is removed may hold the same plan the lapse set:
    // it is still another plan, and must not be overwritten or removed.
    it('never touches a plan that moved up and holds the same plan', async () => {
      const { storage } = await setUp([DEFAULT_PLAN, WALK]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      const [first] = unwrap(await storage.profile.loadEntries()).plans;
      unwrap(await storage.profile.removePlan(first?.id ?? 0));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK]);
    });

    it('never removes a plan that moved up after the plan the lapse added', async () => {
      const { storage } = await setUp([]);
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: CALL })));
      unwrap(await storage.profile.savePlan(null, WALK));
      const [first] = unwrap(await storage.profile.loadEntries()).plans;
      unwrap(await storage.profile.removePlan(first?.id ?? 0));
      unwrap(await storage.profile.savePlan(null, CALL));

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK, CALL]);
    });

    it('keeps a plan edited after the lapse', async () => {
      const { storage, rawDatabase } = await setUp();
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      const raw = await rawDatabase();
      await raw.run("UPDATE plan SET trigger_id = 'boredom'");
      await raw.close();

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([{ ...WALK, trigger: 'boredom' }]);
    });

    it('leaves the plan alone when the stored change cannot be read', async () => {
      const { storage, rawDatabase } = await setUp();
      const recorded = unwrap(await storage.lapses.record(lapse({ plan: WALK })));
      const raw = await rawDatabase();
      await raw.run("UPDATE lapse_detail SET previous_plan = 'oops'");
      await raw.close();

      unwrap(await storage.lapses.undo(recorded.id));
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK]);
    });

    it('reports a lapse that is not there', async () => {
      const { storage } = await setUp();
      expect(await storage.lapses.undo(42)).toEqual(err('lapse-not-found'));
    });

    it('changes nothing when a write fails partway', async () => {
      const { storage, rawDatabase, rows } = await setUp();
      const recorded = unwrap(
        await storage.lapses.record(
          lapse({
            details: { place: 'bedroom', context: [] },
            plan: WALK,
          }),
        ),
      );
      const raw = await rawDatabase();
      await raw.exec(`
        CREATE TRIGGER fail_on_delete BEFORE DELETE ON lapse
        BEGIN SELECT RAISE(ABORT, 'disk full'); END;
      `);
      await raw.close();

      expect(await storage.lapses.undo(recorded.id)).toEqual(err('storage-failed'));
      expect(await storage.journey.load()).toEqual(ok(journeyOf(START, [NOW])));
      expect(rows('SELECT lapse_id FROM lapse_detail')).toEqual([{ lapse_id: recorded.id }]);
      expect(unwrap(await storage.profile.load()).plans).toEqual([WALK]);
    });
  });

  describe('latest', () => {
    it('is the last lapse logged, even when it was backdated before another', async () => {
      const { storage } = await setUp();
      unwrap(await storage.lapses.record(lapse({ at: NOW })));
      const backdated = unwrap(
        await storage.lapses.record(lapse({ at: NOW - MS_PER_HOUR, recordedAt: NOW + 5 })),
      );

      expect(await storage.lapses.latest()).toEqual(ok(backdated));
    });

    it('ignores a damaged row rather than offering to undo it', async () => {
      const { storage, rawDatabase } = await setUp();
      const raw = await rawDatabase();
      await raw.run('INSERT INTO lapse (at, recorded_at) VALUES (?, ?)', [-1, NOW]);
      await raw.close();

      expect(await storage.lapses.latest()).toEqual(ok(null));
    });

    it('reads a damaged time of logging as none', async () => {
      const { storage, rawDatabase } = await setUp();
      const raw = await rawDatabase();
      await raw.run('INSERT INTO lapse (at, recorded_at) VALUES (?, ?)', [NOW, -1]);
      await raw.close();

      expect(await storage.lapses.latest()).toEqual(ok({ id: 1, at: NOW, recordedAt: null }));
    });
  });

  it('reports storage errors', async () => {
    const { storage } = await setUp();
    await storage.close();

    expect(await storage.lapses.record(lapse())).toEqual(err('storage-failed'));
    expect(await storage.lapses.undo(1)).toEqual(err('storage-failed'));
    expect(await storage.lapses.latest()).toEqual(err('storage-failed'));
  });
});
