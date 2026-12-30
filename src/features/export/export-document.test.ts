import { BACKUP_TABLES, type BackupSnapshot } from '@/data/backup-repository';
import { openStorage } from '@/data/open-storage';
import { DATABASE_NAME } from '@/data/storage-deps';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { URGE_OUTCOMES } from '@/domain/urge';
import {
  buildExport,
  encodeExport,
  EXPORT_COLUMNS,
  EXPORT_FORMAT,
} from '@/features/export/export-document';
import { createI18n } from '@/lib/i18n';
import en from '@/lib/i18n/locales/en.json';
import fr from '@/lib/i18n/locales/fr.json';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { seedJourney } from '@test/seed';
import { fixedOffset, zoneOffsetAt } from '@test/zones';

jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en' }] }));

const NOW = Date.UTC(2026, 11, 13, 9, 30);
const PARIS = zoneOffsetAt('Europe/Paris');

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

function snapshotOf(tables: BackupSnapshot['tables']): BackupSnapshot {
  return { format: 1, schemaVersion: 7, createdAt: NOW, tables, settings: {} };
}

const deps = { t: createI18n('en').t, language: 'en', offsetAt: fixedOffset(60) };

describe('readable export', () => {
  it('decides on every column of every table a backup holds', async () => {
    const { disk } = await setUp();

    expect(Object.keys(EXPORT_COLUMNS).sort()).toEqual([...BACKUP_TABLES].sort());
    for (const [table, { read, left }] of Object.entries(EXPORT_COLUMNS)) {
      const columns = disk
        .query(DATABASE_NAME, `SELECT name FROM pragma_table_info('${table}')`)
        .map((row) => row.name);
      expect({ table, columns: [...read, ...left].sort() }).toEqual({
        table,
        columns: [...columns].sort(),
      });
    }
  });

  it('writes the data of the database as a person reads it', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1, 21, 0)));
    const raw = await fake.rawDatabase();
    await raw.run('INSERT INTO lapse (id, at, recorded_at) VALUES (4, ?, ?)', [
      Date.UTC(2026, 10, 20, 22, 15),
      Date.UTC(2026, 10, 21, 7, 0),
    ]);
    await raw.run(
      `INSERT INTO lapse_detail (lapse_id, place_id, context, previous_plan, new_plan, plan_id)
       VALUES (4, 'bedroom', '["stress","boredom"]', ?, ?, 1)`,
      [
        JSON.stringify({ trigger: 'stress', action: { kind: 'preset', id: 'guided-breathing' } }),
        JSON.stringify({ trigger: 'urge', action: { kind: 'custom', text: 'Appeler Léa' } }),
      ],
    );
    await raw.run(
      `INSERT INTO urge_event (started_at, ended_at, outcome) VALUES (?, ?, 'held'), (?, NULL, NULL)`,
      [Date.UTC(2026, 10, 22, 20, 0), Date.UTC(2026, 10, 22, 20, 18), Date.UTC(2026, 10, 23, 8, 0)],
    );
    await raw.run(
      `INSERT INTO check_in (local_day, recorded_at, updated_at, mood, urge_level, context, note)
       VALUES (20780, ?, ?, 4, 'light', '["tiredness"]', 'Une bonne journée')`,
      [Date.UTC(2026, 10, 23, 19, 0), Date.UTC(2026, 10, 23, 19, 5)],
    );
    await raw.run(
      `INSERT INTO journal_note (local_day, created_at, utc_offset, updated_at, title, body)
       VALUES (20780, ?, -300, ?, NULL, 'Écrit à New York')`,
      [Date.UTC(2026, 10, 23, 23, 0), Date.UTC(2026, 10, 24, 1, 0)],
    );
    await raw.run("INSERT INTO unlocked_rank (rank_id) VALUES ('novice'), ('apprentice')");
    await raw.run(
      `INSERT INTO reason (position, preset_id, custom_text)
       VALUES (1, NULL, 'Pour ma fille'), (0, 'sleep', NULL)`,
    );
    await raw.run(
      "INSERT INTO risk_moment (preset_id, position) VALUES ('weekend', 1), ('stress', 0)",
    );
    await raw.run(
      `INSERT INTO plan (position, trigger_id, action_preset_id, action_custom_text)
       VALUES (0, 'stress', 'walk-ten-minutes', NULL)`,
    );
    await raw.close();

    const snapshot = unwrap(await fake.storage.backup.read(NOW));
    const document = buildExport(snapshot, { ...deps, offsetAt: PARIS });

    expect(document).toEqual({
      app: 'flust',
      format: EXPORT_FORMAT,
      exportedAt: '2026-12-13T10:30:00+01:00',
      language: 'en',
      journey: { startedAt: '2026-11-01T22:00:00+01:00' },
      lapses: [
        {
          at: '2026-11-20T23:15:00+01:00',
          recordedAt: '2026-11-21T08:00:00+01:00',
          place: en.presets.places.bedroom,
          context: [en.presets.riskMoments.stress, en.presets.riskMoments.boredom],
          planBefore: 'If stress builds up, then I start the guided breathing.',
          planAfter: 'If an urge hits, then Appeler Léa',
        },
      ],
      urges: [
        {
          startedAt: '2026-11-22T21:00:00+01:00',
          endedAt: '2026-11-22T21:18:00+01:00',
          outcome: en.export.outcomes.held,
        },
        { startedAt: '2026-11-23T09:00:00+01:00', endedAt: null, outcome: null },
      ],
      checkIns: [
        {
          day: '2026-11-23',
          recordedAt: '2026-11-23T20:00:00+01:00',
          updatedAt: '2026-11-23T20:05:00+01:00',
          mood: '4 out of 5',
          urge: en.checkIn.urgeLevels.light,
          context: [en.presets.riskMoments.tiredness],
          note: 'Une bonne journée',
        },
      ],
      journal: [
        {
          day: '2026-11-23',
          createdAt: '2026-11-23T18:00:00-05:00',
          updatedAt: '2026-11-24T02:00:00+01:00',
          title: null,
          body: 'Écrit à New York',
        },
      ],
      ranks: [en.ranks.names.novice, en.ranks.names.apprentice],
      reasons: [en.presets.reasons.sleep, 'Pour ma fille'],
      riskMoments: [en.presets.riskMoments.stress, en.presets.riskMoments.weekend],
      plans: ['If stress builds up, then I go out for a ten-minute walk.'],
    });
  });

  it('says nothing of the trusted person', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));
    const written = { name: 'Zoélie', number: '06 39 98 01 23', message: 'Tu peux parler ?' };
    unwrap(await fake.storage.trustedPerson.save(unwrap(parseTrustedPerson(written))));

    const snapshot = unwrap(await fake.storage.backup.read(NOW));
    expect(JSON.stringify(snapshot)).toContain('Zoélie');
    const file = JSON.stringify(buildExport(snapshot, deps));

    for (const text of ['Zoélie', '39 98', '0639980123', 'Tu peux parler', 'trusted']) {
      expect(file).not.toContain(text);
    }
  });

  it('keeps a value flust cannot read as it was stored, so that nothing goes missing', () => {
    const document = buildExport(
      snapshotOf({
        lapse: [{ id: 1, at: 'yesterday', recorded_at: null }],
        lapse_detail: [
          {
            lapse_id: 1,
            place_id: 'garden',
            context: '["stress","moon"]',
            previous_plan: '{"broken"',
            new_plan: '{"trigger":"moon","action":{"kind":"preset","id":"dance"}}',
            plan_id: null,
          },
        ],
        urge_event: [{ id: 1, started_at: 5, ended_at: 6, outcome: 'gave-up' }],
        check_in: [
          {
            id: 1,
            local_day: 'monday',
            recorded_at: 1,
            updated_at: 1,
            mood: 'fine',
            urge_level: 'huge',
            context: 'not json',
            note: null,
          },
        ],
        unlocked_rank: [{ rank_id: 'emperor' }],
        reason: [{ id: 1, position: 0, preset_id: 'money', custom_text: null }],
        risk_moment: [{ preset_id: 'rain', position: 0 }],
        plan: [
          {
            id: 1,
            position: 0,
            trigger_id: 'rain',
            action_preset_id: null,
            action_custom_text: 'Lire',
          },
        ],
      }),
      deps,
    );

    expect(document.lapses).toEqual([
      {
        at: 'yesterday',
        recordedAt: null,
        place: 'garden',
        context: [en.presets.riskMoments.stress, 'moon'],
        planBefore: '{"broken"',
        planAfter: '{"trigger":"moon","action":{"kind":"preset","id":"dance"}}',
      },
    ]);
    expect(document.urges[0]?.outcome).toBe('gave-up');
    expect(document.checkIns[0]).toMatchObject({
      day: 'monday',
      mood: 'fine',
      urge: 'huge',
      context: ['not json'],
    });
    expect(document.ranks).toEqual(['emperor']);
    expect(document.reasons).toEqual(['money']);
    expect(document.riskMoments).toEqual(['rain']);
    expect(document.plans).toEqual(['rain, Lire']);
  });

  it('keeps as stored a number no date can hold, and a list that holds anything but text', () => {
    const document = buildExport(
      snapshotOf({
        urge_event: [{ id: 1, started_at: 1e16, ended_at: -5, outcome: null }],
        check_in: [
          {
            id: 1,
            local_day: 1e9,
            recorded_at: 1.5,
            updated_at: 1,
            mood: 3,
            urge_level: 'none',
            context: '["stress",null]',
            note: null,
          },
          {
            id: 2,
            local_day: 2,
            recorded_at: 1,
            updated_at: 1,
            mood: 3,
            urge_level: 'none',
            context: '[1e999]',
            note: null,
          },
        ],
        journal_note: [
          {
            id: 1,
            local_day: 1,
            created_at: Date.UTC(2026, 0, 1),
            utc_offset: 5000,
            updated_at: 1,
            title: null,
            body: 'x',
          },
        ],
      }),
      deps,
    );

    expect(document.urges[0]).toMatchObject({ startedAt: '10000000000000000', endedAt: '-5' });
    expect(document.checkIns.map((checkIn) => [checkIn.day, checkIn.recordedAt])).toEqual([
      ['1970-01-03', '1970-01-01T01:00:00+01:00'],
      ['1000000000', '1.5'],
    ]);
    expect(document.checkIns.map((checkIn) => checkIn.context)).toEqual([
      ['[1e999]'],
      ['["stress",null]'],
    ]);
    // An offset outside the schema's range gives way to the phone's zone.
    expect(document.journal[0]?.createdAt).toBe('2026-01-01T01:00:00+01:00');
  });

  it('holds no setting, key or row of this phone alone', async () => {
    const fake = await setUp();
    await seedJourney(fake, journeyOf(Date.UTC(2026, 10, 1)));
    const snapshot = unwrap(await fake.storage.backup.read(NOW));

    const document = buildExport(
      { ...snapshot, settings: { language: 'fr', theme: 'dark', lock: '{"enabled":true}' } },
      deps,
    );

    expect(Object.keys(document).sort()).toEqual(
      [
        'app',
        'format',
        'exportedAt',
        'language',
        'journey',
        'lapses',
        'urges',
        'checkIns',
        'journal',
        'ranks',
        'reasons',
        'riskMoments',
        'plans',
      ].sort(),
    );
    const text = new TextDecoder().decode(encodeExport(document));
    expect(text).not.toContain('enabled');
    expect(text).not.toContain('theme');
    expect(text).not.toContain(fake.keyStore.value ?? 'no key');
  });

  it('is empty but whole without a journey', () => {
    const document = buildExport(snapshotOf({}), deps);

    expect(document).toMatchObject({
      journey: null,
      lapses: [],
      urges: [],
      checkIns: [],
      journal: [],
      ranks: [],
      reasons: [],
      riskMoments: [],
      plans: [],
    });
  });

  it('writes the choices in the language of the app', () => {
    const document = buildExport(
      snapshotOf({
        urge_event: [{ id: 1, started_at: 5, ended_at: 6, outcome: 'closed' }],
        risk_moment: [{ preset_id: 'weekend', position: 0 }],
      }),
      { ...deps, t: createI18n('fr').t, language: 'fr' },
    );

    expect(document.language).toBe('fr');
    expect(document.urges[0]?.outcome).toBe(fr.export.outcomes.closed);
    expect(document.riskMoments).toEqual([fr.presets.riskMoments.weekend]);
  });

  it.each([
    ['en', en],
    ['fr', fr],
  ] as const)('names every outcome of an urge in %s, and nothing else', (_, locale) => {
    expect(Object.keys(locale.export.outcomes).sort()).toEqual([...URGE_OUTCOMES].sort());
  });

  it('is indented JSON that reads back as the same document', () => {
    const document = buildExport(snapshotOf({}), deps);
    const text = new TextDecoder().decode(encodeExport(document));

    expect(text).toContain('\n  "app": "flust",\n');
    expect(text.endsWith('}\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(document);
  });
});
