import { openStorage } from '@/data/open-storage';
import { DEFAULT_PLAN } from '@/domain/onboarding';
import { ok } from '@/domain/result';
import { MS_PER_HOUR } from '@/domain/time';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { NO_PROTECTION_SETTINGS } from '@test/protection';

const START = Date.UTC(2026, 0, 1);
const AT = START + 3 * 24 * MS_PER_HOUR;

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  unwrap(
    await storage.onboarding.complete({
      journey: journeyOf(START),
      reasons: [],
      riskMoments: ['stress'],
      plans: [DEFAULT_PLAN],
      ...NO_PROTECTION_SETTINGS,
    }),
  );
  return { ...fake, storage };
}

describe('statistics repository', () => {
  it('reads nothing before anything happened', async () => {
    const { storage } = await setUp();
    expect(await storage.statistics.read()).toEqual(
      ok({ lapses: [], urges: [], checkInContexts: [] }),
    );
  });

  it('reads the lapses with their place and context, the visits and the check-in contexts', async () => {
    const { storage } = await setUp();
    unwrap(
      await storage.lapses.record({
        at: AT + MS_PER_HOUR,
        recordedAt: AT + MS_PER_HOUR,
        details: { place: 'bedroom', context: ['stress', 'boredom'] },
        plan: null,
      }),
    );
    unwrap(await storage.lapses.record({ at: AT, recordedAt: AT, details: null, plan: null }));
    const held = unwrap(await storage.urges.start(AT + 2 * MS_PER_HOUR));
    unwrap(await storage.urges.finish(held, AT + 3 * MS_PER_HOUR, 'held'));
    unwrap(await storage.urges.start(AT + 4 * MS_PER_HOUR));
    unwrap(
      await storage.checkIns.save(20_000, AT, {
        mood: 3,
        urge: 'light',
        context: ['weekend'],
        note: null,
      }),
    );
    unwrap(
      await storage.checkIns.save(20_001, AT, { mood: 4, urge: 'none', context: [], note: null }),
    );

    expect(await storage.statistics.read()).toEqual(
      ok({
        lapses: [
          { at: AT, place: null, context: [] },
          { at: AT + MS_PER_HOUR, place: 'bedroom', context: ['stress', 'boredom'] },
        ],
        urges: [
          { startedAt: AT + 2 * MS_PER_HOUR, outcome: 'held' },
          { startedAt: AT + 4 * MS_PER_HOUR, outcome: null },
        ],
        checkInContexts: [['weekend'], []],
      }),
    );
  });

  it('drops what this build cannot read and keeps the rest of the row', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.exec(`
      INSERT INTO lapse (id, at) VALUES (90, ${AT});
      INSERT INTO lapse_detail (lapse_id, place_id, context)
        VALUES (90, 'attic', '["stress","unknown","stress",3]');
      INSERT INTO lapse (id, at) VALUES (91, -1);
      INSERT INTO lapse (id, at) VALUES (92, ${AT + 1});
      INSERT INTO lapse_detail (lapse_id, place_id, context) VALUES (92, 'work', 'not json');
      INSERT INTO urge_event (started_at) VALUES (${AT});
      INSERT INTO urge_event (started_at) VALUES (-1);
      INSERT INTO check_in (local_day, recorded_at, updated_at, mood, urge_level, context)
        VALUES (20000, ${AT}, ${AT}, 3, 'light', '{"stress":true}');
    `);
    await raw.close();

    expect(await storage.statistics.read()).toEqual(
      ok({
        lapses: [
          { at: AT, place: null, context: ['stress'] },
          { at: AT + 1, place: 'work', context: [] },
        ],
        urges: [{ startedAt: AT, outcome: null }],
        checkInContexts: [[]],
      }),
    );
  });

  it('leaves out a lapse before the start or at no date, as the journey does', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.exec(`
      INSERT INTO lapse (id, at) VALUES (90, ${START - 1});
      INSERT INTO lapse_detail (lapse_id, place_id, context) VALUES (90, 'work', '["stress"]');
      INSERT INTO lapse (id, at) VALUES (91, ${START});
      INSERT INTO lapse (id, at) VALUES (92, ${Number.MAX_SAFE_INTEGER});
    `);
    await raw.close();

    expect(unwrap(await storage.statistics.read()).lapses).toEqual([
      { at: START, place: null, context: [] },
    ]);
    // Nor is one at no date the last one, which would hide the undo of the real one.
    expect(unwrap(await storage.lapses.latest())?.id).toBe(91);
  });

  it('reports storage errors', async () => {
    const { storage } = await setUp();
    await storage.close();
    const result = await storage.statistics.read();
    expect(result.ok).toBe(false);
  });
});
