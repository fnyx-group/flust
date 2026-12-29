import { openStorage } from '@/data/open-storage';
import { NO_ANSWERS } from '@/domain/reminder-suggestion';
import { DEFAULT_REMINDER_SETTINGS } from '@/domain/reminders';
import { err, ok } from '@/domain/result';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

describe('reminder repository', () => {
  it('has every reminder off before any is turned on', async () => {
    const { storage } = await setUp();
    expect(await storage.reminders.load()).toEqual(ok(DEFAULT_REMINDER_SETTINGS));
  });

  it('loads the settings last saved', async () => {
    const { storage } = await setUp();
    const settings = { ...DEFAULT_REMINDER_SETTINGS, ranks: true, checkInSince: 20_000 };
    expect(await storage.reminders.save(settings)).toEqual(ok(undefined));
    expect(await storage.reminders.load()).toEqual(ok(settings));
  });

  it('reads a damaged value as reminders off', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('reminders', '{broken')");
    await raw.close();

    expect(await storage.reminders.load()).toEqual(ok(DEFAULT_REMINDER_SETTINGS));
  });

  it('keeps that a prompt waits for its answer, until it has one', async () => {
    const { storage } = await setUp();
    expect(await storage.reminders.loadPromptOpen()).toEqual(ok(false));
    unwrap(await storage.reminders.savePromptOpen(true));
    expect(await storage.reminders.loadPromptOpen()).toEqual(ok(true));
    unwrap(await storage.reminders.savePromptOpen(false));
    expect(await storage.reminders.loadPromptOpen()).toEqual(ok(false));
  });

  it('has no answer to a suggestion before the first one, then the last ones saved', async () => {
    const { storage } = await setUp();
    expect(await storage.reminders.loadAnswers()).toEqual(ok(NO_ANSWERS));
    const answers = {
      answered: [
        { weekday: 1, slot: 5 },
        { weekday: null, slot: 0 },
      ],
      day: 20_000,
    } as const;
    unwrap(await storage.reminders.saveAnswers(answers, null));
    expect(await storage.reminders.loadAnswers()).toEqual(ok(answers));
    // A no changes no reminder.
    expect(await storage.reminders.load()).toEqual(ok(DEFAULT_REMINDER_SETTINGS));
  });

  it('stores the reminder of a yes with the answer', async () => {
    const { storage } = await setUp();
    const answers = { answered: [{ weekday: 1, slot: 5 }], day: 20_000 } as const;
    const harderHours = { on: true, weekday: 1, minute: 1170 } as const;
    const settings = { ...DEFAULT_REMINDER_SETTINGS, harderHours };
    unwrap(await storage.reminders.saveAnswers(answers, settings));
    expect(await storage.reminders.loadAnswers()).toEqual(ok(answers));
    expect(await storage.reminders.load()).toEqual(ok(settings));
  });

  it.each([
    ['{broken', NO_ANSWERS],
    ['[]', NO_ANSWERS],
    ['{"answered":3,"day":"soon"}', NO_ANSWERS],
    [
      `{"answered":[null,{"weekday":9,"slot":1},{"weekday":1,"slot":6},{"weekday":1,"slot":-1},
        {"weekday":1,"slot":"2"},{"weekday":1,"slot":0.5},{"weekday":null,"slot":5}],"day":12}`,
      { answered: [{ weekday: null, slot: 5 }], day: 12 },
    ],
  ])('keeps the answers it can read of %s', async (stored, read) => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('reminder-suggestion', ?)", [stored]);
    await raw.close();
    expect(await storage.reminders.loadAnswers()).toEqual(ok(read));
  });

  it('reports storage failures', async () => {
    const { storage } = await setUp();
    await storage.close();

    expect(await storage.reminders.load()).toEqual(err('storage-failed'));
    expect(await storage.reminders.save(DEFAULT_REMINDER_SETTINGS)).toEqual(err('storage-failed'));
    expect(await storage.reminders.loadAnswers()).toEqual(err('storage-failed'));
    expect(await storage.reminders.saveAnswers(NO_ANSWERS, null)).toEqual(err('storage-failed'));
  });
});
