import { openStorage } from '@/data/open-storage';
import { DATABASE_NAME } from '@/data/storage-deps';
import { err, ok } from '@/domain/result';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const LEA = unwrap(parseTrustedPerson({ name: 'Léa', number: '+33 6 39 98 01 23', message: '' }));
const SAM = unwrap(
  parseTrustedPerson({ name: 'Sam', number: '06.39.98.01.24', message: 'Tu peux parler ?' }),
);

async function setUp() {
  const fake = createFakeStorage();
  const storage = unwrap(await openStorage(fake.deps));
  return { ...fake, storage };
}

async function reading(value: string) {
  const { storage, rawDatabase } = await setUp();
  const raw = await rawDatabase();
  await raw.run("INSERT INTO setting (key, value) VALUES ('trusted-person', ?)", [value]);
  await raw.close();
  return storage.trustedPerson.load();
}

describe('trusted person repository', () => {
  it('has nobody before someone is added', async () => {
    const { storage } = await setUp();
    expect(await storage.trustedPerson.load()).toEqual(ok(null));
  });

  it('keeps one person, whose number stays as it was typed', async () => {
    const { storage } = await setUp();
    expect(await storage.trustedPerson.save(LEA)).toEqual(ok(undefined));
    expect(await storage.trustedPerson.load()).toEqual(ok(LEA));
    unwrap(await storage.trustedPerson.save(SAM));
    expect(await storage.trustedPerson.load()).toEqual(ok(SAM));
  });

  it('removes the person alone, and leaves no row behind', async () => {
    const { storage, disk } = await setUp();
    unwrap(await storage.settings.saveLanguage('fr'));
    unwrap(await storage.trustedPerson.save(SAM));
    expect(await storage.trustedPerson.remove()).toEqual(ok(undefined));
    expect(await storage.trustedPerson.remove()).toEqual(ok(undefined));
    expect(await storage.trustedPerson.load()).toEqual(ok(null));
    expect(disk.query(DATABASE_NAME, 'SELECT key FROM setting')).toEqual([{ key: 'language' }]);
  });

  it.each([
    ['nothing readable', 'Léa'],
    ['no name', '{"number":"0639980123","message":null}'],
    ['no number', '{"name":"Léa","message":null}'],
    ['a code in the place of the number', '{"name":"Léa","number":"**21*0639980123#"}'],
    ['a help number', '{"name":"Léa","number":"3114"}'],
  ])('tells a row with %s from nobody', async (_, value) => {
    expect(await reading(value)).toEqual(ok('unreadable'));
  });

  it('removes a row that cannot be read', async () => {
    const { storage, rawDatabase, disk } = await setUp();
    const raw = await rawDatabase();
    await raw.run("INSERT INTO setting (key, value) VALUES ('trusted-person', 'Léa')");
    await raw.close();
    expect(await storage.trustedPerson.remove()).toEqual(ok(undefined));
    expect(await storage.trustedPerson.load()).toEqual(ok(null));
    expect(disk.query(DATABASE_NAME, 'SELECT key FROM setting')).toEqual([]);
  });

  it.each(['12', '"a & b"'])('keeps a person whose message is %s, without it', async (message) => {
    const value = `{"name":"Léa","number":"+33 6 39 98 01 23","message":${message}}`;
    expect(await reading(value)).toEqual(ok(LEA));
  });

  it('reports storage failures', async () => {
    const { storage } = await setUp();
    await storage.close();
    expect(await storage.trustedPerson.load()).toEqual(err('storage-failed'));
    expect(await storage.trustedPerson.save(LEA)).toEqual(err('storage-failed'));
    expect(await storage.trustedPerson.remove()).toEqual(err('storage-failed'));
  });
});
