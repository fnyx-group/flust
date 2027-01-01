import { openStorage } from '@/data/open-storage';
import { err, ok } from '@/domain/result';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

describe('settings repository', () => {
  it('has no language before one is chosen', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.loadLanguage()).toEqual(ok(null));
  });

  it('loads the last language saved', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.saveLanguage('fr')).toEqual(ok(undefined));
    unwrap(await storage.settings.saveLanguage('en'));
    expect(await storage.settings.loadLanguage()).toEqual(ok('en'));
  });

  it('returns the stored value as written, for the caller to validate', async () => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('language', 'de')");
    await raw.close();

    expect(await storage.settings.loadLanguage()).toEqual(ok('de'));
  });

  it('keeps the theme apart from the language, as written', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.loadTheme()).toEqual(ok(null));
    unwrap(await storage.settings.saveLanguage('fr'));
    unwrap(await storage.settings.saveTheme('light'));
    expect(await storage.settings.saveTheme('sepia')).toEqual(ok(undefined));
    expect(await storage.settings.loadTheme()).toEqual(ok('sepia'));
    expect(await storage.settings.loadLanguage()).toEqual(ok('fr'));
  });

  it('keeps the breathing rhythm, as written', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.loadBreathingRhythm()).toEqual(ok(null));
    unwrap(await storage.settings.saveBreathingRhythm('square'));
    expect(await storage.settings.saveBreathingRhythm('even')).toEqual(ok(undefined));
    expect(await storage.settings.loadBreathingRhythm()).toEqual(ok('even'));
    expect(await storage.settings.loadTheme()).toEqual(ok(null));
  });

  it('shows the plans and the reasons until they are hidden, then keeps the last choice', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.loadPlansHidden()).toEqual(ok(false));
    expect(await storage.settings.savePlansHidden(true)).toEqual(ok(undefined));
    expect(await storage.settings.loadPlansHidden()).toEqual(ok(true));
    unwrap(await storage.settings.savePlansHidden(false));
    expect(await storage.settings.loadPlansHidden()).toEqual(ok(false));
    expect(await storage.settings.loadBreathingRhythm()).toEqual(ok(null));
  });

  it.each(['', 'false', 'SHOWN'])('hides them when the choice is stored as %p', async (value) => {
    const { storage, rawDatabase } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('plans-and-reasons', ?)", [value]);
    await raw.close();

    expect(await storage.settings.loadPlansHidden()).toEqual(ok(true));
  });

  it('has no low mood dismissal before the card is closed', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.loadLowMoodDismissedDay()).toEqual(ok(null));
  });

  it('loads the last day the low mood card was closed on', async () => {
    const { storage } = await setUp();
    expect(await storage.settings.saveLowMoodDismissedDay(20_000)).toEqual(ok(undefined));
    unwrap(await storage.settings.saveLowMoodDismissedDay(20_001));
    expect(await storage.settings.loadLowMoodDismissedDay()).toEqual(ok(20_001));
  });

  it.each(['', 'today', '1.5', '1e3', '99999999999999999999'])(
    'reads a dismissed day stored as %p as none',
    async (value) => {
      const { storage, rawDatabase } = await setUp();
      const raw = await rawDatabase();
      await raw.run("INSERT INTO setting (key, value) VALUES ('low-mood-dismissed-day', ?)", [
        value,
      ]);
      await raw.close();

      expect(await storage.settings.loadLowMoodDismissedDay()).toEqual(ok(null));
    },
  );

  it('reports storage failures', async () => {
    const { storage } = await setUp();
    await storage.close();

    expect(await storage.settings.loadLanguage()).toEqual(err('storage-failed'));
    expect(await storage.settings.saveLanguage('fr')).toEqual(err('storage-failed'));
    expect(await storage.settings.loadTheme()).toEqual(err('storage-failed'));
    expect(await storage.settings.saveTheme('dark')).toEqual(err('storage-failed'));
    expect(await storage.settings.loadBreathingRhythm()).toEqual(err('storage-failed'));
    expect(await storage.settings.saveBreathingRhythm('even')).toEqual(err('storage-failed'));
    expect(await storage.settings.loadPlansHidden()).toEqual(err('storage-failed'));
    expect(await storage.settings.savePlansHidden(true)).toEqual(err('storage-failed'));
    expect(await storage.settings.loadLowMoodDismissedDay()).toEqual(err('storage-failed'));
    expect(await storage.settings.saveLowMoodDismissedDay(1)).toEqual(err('storage-failed'));
  });
});
