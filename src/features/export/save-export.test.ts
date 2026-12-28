import { Platform } from 'react-native';

import { saveExport } from '@/features/export/save-export';

const NAME = 'flust-export-2026-12-28.json';
const FILE = new Uint8Array([1]);
const SAVED = { saved: true, name: NAME } as const;

function setUp({ chosen = true, open = true, locked = false } = {}) {
  const dialogs = {
    saveAs: jest.fn(async () => SAVED),
    chooseExport: jest.fn(async () => chosen),
    writeExport: jest.fn(async () => SAVED),
    discardExport: jest.fn(async () => true),
  };
  let answer = (_: boolean) => undefined as void;
  const lock = {
    withFileDialog: async <T>(dialog: () => Promise<T>) => (locked ? 'locked' : dialog()),
    whenOpen: jest.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        }),
    ),
  };
  const save = async () => {
    const saved = saveExport(dialogs, lock, NAME, FILE);
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    // Nothing is written before the answer of the lock.
    expect(dialogs.writeExport).not.toHaveBeenCalled();
    answer(open);
    return saved;
  };
  return { dialogs, lock, save };
}

afterEach(() => jest.restoreAllMocks());

describe('on Android', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'android');
  });

  it('writes the file to the place chosen once flust is open', async () => {
    const { dialogs, save } = setUp();
    expect(await save()).toEqual(SAVED);
    expect(dialogs.chooseExport).toHaveBeenCalledWith(NAME);
    expect(dialogs.writeExport).toHaveBeenCalledWith(FILE);
    expect(dialogs.discardExport).not.toHaveBeenCalled();
  });

  it('gives the place up and writes nothing when no unlock comes', async () => {
    const { dialogs, save } = setUp({ open: false });
    expect(await save()).toBe('locked');
    expect(dialogs.writeExport).not.toHaveBeenCalled();
    expect(dialogs.discardExport).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['is not deleted', async () => false],
    ['may not be deleted', () => Promise.reject(new Error('No context'))],
  ])('says so when the empty file of the dialog %s', async (_, discard) => {
    const { dialogs, save } = setUp({ open: false });
    dialogs.discardExport.mockImplementation(discard);
    expect(await save()).toBe('empty-file-left');
  });

  it('waits for nothing when the dialog was closed or did not open', async () => {
    const closed = setUp({ chosen: false });
    expect(await closed.save()).toEqual({ saved: false });
    expect(closed.lock.whenOpen).not.toHaveBeenCalled();
    const refused = setUp({ locked: true });
    expect(await refused.save()).toBe('locked');
    expect(refused.dialogs.chooseExport).not.toHaveBeenCalled();
  });
});

it('saves in one step on iOS, where flust closes the dialog when it locks', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const { dialogs, lock, save } = setUp();
  expect(await save()).toEqual(SAVED);
  expect(dialogs.saveAs).toHaveBeenCalledWith(NAME, FILE, 'export');
  expect(lock.whenOpen).not.toHaveBeenCalled();
});
