import { parseSnapshot } from '@/data/snapshot-codec';

const VALID = {
  format: 1,
  schemaVersion: 3,
  createdAt: 1,
  tables: { journey: [{ id: 1, start_at: 2 }] },
  settings: { language: 'fr' },
};

function parse(value: unknown) {
  return parseSnapshot(new TextEncoder().encode(JSON.stringify(value)), 5);
}

describe('parseSnapshot', () => {
  it('reads a snapshot of this format', () => {
    expect(parse(VALID)).toEqual({ ok: true, value: VALID });
  });

  it.each([
    ['null', null],
    ['a format that is not a whole number', { ...VALID, format: 1.5 }],
    ['no schema version', { ...VALID, schemaVersion: undefined }],
    ['a date that is not a number', { ...VALID, createdAt: '2026' }],
    ['tables that are not an object', { ...VALID, tables: [] }],
    ['rows that are not a list', { ...VALID, tables: { journey: {} } }],
    ['a row that is not an object', { ...VALID, tables: { journey: [1] } }],
    ['a setting that is not text', { ...VALID, settings: { language: 1 } }],
    ['settings that are not an object', { ...VALID, settings: 'fr' }],
  ])('refuses %s', (_, value) => {
    expect(parse(value)).toEqual({ ok: false, error: 'not-a-backup' });
  });

  // Such as the trusted person, for a flust that had none.
  it('leaves out a setting it does not know', () => {
    const settings = { language: 'fr', 'setting-of-a-later-flust': '{}' };
    expect(parse({ ...VALID, settings })).toMatchObject({
      ok: true,
      value: { settings: { language: 'fr' } },
    });
    expect(JSON.stringify(parse({ ...VALID, settings }))).not.toContain('later-flust');
  });

  it('asks for an update before looking at the rest', () => {
    expect(parse({ format: 2, schemaVersion: 1 })).toEqual({ ok: false, error: 'too-new' });
    expect(parse({ format: 1, schemaVersion: 6 })).toEqual({ ok: false, error: 'too-new' });
  });
});
