import { Stack } from 'expo-router';
import { act, fireEvent, renderHook, renderRouter, screen } from 'expo-router/testing-library';
import { useEffect, type PropsWithChildren } from 'react';
import {
  AccessibilityInfo,
  Dimensions,
  Keyboard,
  Platform,
  StyleSheet,
  type TextStyle,
} from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage } from '@/data/open-storage';
import { err, ok, type Result } from '@/domain/result';
import type { CheckedBackup, RestoreError } from '@/data/restore-database';
import { BackupScreen } from '@/features/backup/backup-screen';
import { checkPassphrase, MAX_BACKUP_BYTES } from '@/domain/backup';
import { ExportScreen } from '@/features/export/export-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { useRouter } from '@/features/navigation/use-router';
import { CheckScreen } from '@/features/restore/check-screen';
import { RestoreScreen } from '@/features/restore/restore-screen';
import { useBackupFile } from '@/features/restore/use-backup-file';
import { SessionContext, type Session } from '@/features/session/session-context';
import { EraseScreen } from '@/features/settings/erase-screen';
import {
  CheckBackupContext,
  EraseAllContext,
  RestoreContext,
  StorageContext,
} from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { useTheme } from '@/ui/theme-context';
import { journeyOf, unwrap } from '@test/arbitraries';
import { fakePlaces, scrollOf } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { systemBack, withSystemBack } from '@test/system-back';

// What the backup, the restore, the check, the export and the erase show in each state, over the real database.
// The files themselves and the order of the steps have their own tests.

type Saved = { saved: boolean; name?: string | null };
const mockPhone = {
  confirms: true,
  save: async (): Promise<Saved> => ({ saved: true, name: 'flust.flustbackup' }),
  seal: async () => new Uint8Array(4),
  open: async () => new Uint8Array(4),
  pick: async () => new Uint8Array(4),
  picks: 0,
};
jest.mock('@/data/native', () => ({}));
jest.mock('@/data/native/backup-native', () => ({
  backupNative: {
    pickBackup: async () => {
      mockPhone.picks += 1;
      return mockPhone.pick();
    },
    seal: () => mockPhone.seal(),
    open: () => mockPhone.open(),
    saveAs: () => mockPhone.save(),
  },
}));
jest.mock('@/data/native/file-dialogs', () => ({
  fileDialogs: {
    saveAs: () => mockPhone.save(),
    chooseExport: async () => true,
    writeExport: () => mockPhone.save(),
  },
}));
jest.mock('@/features/lock/local-auth', () => ({
  authenticate: async () => (mockPhone.confirms ? 'success' : 'failed'),
}));
// Every passphrase the backup screen holds goes through it at each render.
jest.mock('@/domain/backup', () => {
  const actual = jest.requireActual<typeof import('@/domain/backup')>('@/domain/backup');
  return { ...actual, checkPassphrase: jest.fn(actual.checkPassphrase) };
});
// The chosen file and its passphrase, as the screens of the restore and of the check hold them.
jest.mock('@/features/restore/use-backup-file', () => {
  const actual = jest.requireActual<typeof import('@/features/restore/use-backup-file')>(
    '@/features/restore/use-backup-file',
  );
  return { ...actual, useBackupFile: jest.fn(actual.useBackupFile) };
});
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

const english = createI18n('en');
const french = createI18n('fr');
const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
const lock: LockApi = {
  settings: { enabled: true, delay: 0 },
  paused: false,
  applySettings: () => undefined,
  security: { kind: 'passcode' },
  locked: false,
  refreshSecurity: async () => ({ kind: 'passcode' }),
  withSystemScreen: (task) => task(),
  withFileDialog: (task) => task(),
  whenOpen: async () => true,
};
const eraseAll = jest.fn();
const restored = jest.fn(async (): Promise<Result<void, RestoreError>> => ok(undefined));

const MADE_AT = new Date(2026, 11, 12, 18).getTime();
const checks = jest.fn(async (): Promise<Result<CheckedBackup, RestoreError>> =>
  ok({ createdAt: MADE_AT }),
);

const settle = () => act(async () => undefined);
const failsWith = (code: string) => async () => {
  throw Object.assign(new Error('Failed'), { code });
};

function setWindow(height: number, fontScale: number, width = 390) {
  const window = { width, height, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}

let goTo: (href: '/backup' | '/export' | '/restore' | '/check-backup') => void = () => undefined;
function Data() {
  const router = useRouter();
  useEffect(() => {
    goTo = (href) => router.push(href);
  }, [router]);
  return null;
}
const routes = {
  _layout: () => <Stack screenOptions={{ headerShown: false }} />,
  data: Data,
  backup: withSystemBack(BackupScreen),
  restore: withSystemBack(RestoreScreen),
  'check-backup': withSystemBack(CheckScreen),
  export: withSystemBack(ExportScreen),
  erase: withSystemBack(EraseScreen),
};

async function open(route: string, { started = true, i18n = english } = {}) {
  const storage = unwrap(await openStorage(createFakeStorage().deps));
  const session = { journey: started ? journeyOf(0) : null } as Session;
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <SessionContext value={session}>
          <StorageContext value={storage}>
            <EraseAllContext value={eraseAll}>
              <RestoreContext value={restored}>
                <CheckBackupContext value={checks}>{children}</CheckBackupContext>
              </RestoreContext>
            </EraseAllContext>
          </StorageContext>
        </SessionContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(routes, { initialUrl: route, wrapper });
  await settle();
}

const button = (name: string) => screen.getByRole('button', { name });
async function press(name: string) {
  const found = screen.getAllByRole('button', { name });
  await fireEvent.press(found[found.length - 1] as (typeof found)[0]);
  await settle();
}
const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);
const inScroll = (element: ReturnType<typeof button>) => {
  for (let host = element.parent; host !== null; host = host.parent) {
    if (host.type === 'RCTScrollView') return true;
  }
  return false;
};
// Held until it is let go, as a slow phone or a dialog left open.
function held<T>(value: T) {
  let release: () => void = () => undefined;
  const wait = new Promise<T>((resolve) => (release = () => resolve(value)));
  return { task: () => wait, release: () => act(async () => release()) };
}
// What the native side of the screen is told, for the gesture of iOS.
const gestureHeld = () =>
  screen.container.queryAll(({ props }) => props.preventNativeDismiss === true).length > 0;
const colorOf = (text: string) =>
  screen
    .getAllByText(text)
    .map(({ props }) => StyleSheet.flatten<TextStyle>(props.style as TextStyle)?.color);
const drawn = () => JSON.stringify(screen.toJSON());

const PASSPHRASE = 'four easy words';
async function fill(passphrase = PASSPHRASE, confirmation = passphrase) {
  await type('Passphrase', passphrase);
  await type('Confirm the passphrase', confirmation);
}

beforeEach(() => {
  setWindow(844, 1);
  // The sheet of the export says on iOS alone that it is gone.
  jest.replaceProperty(Platform, 'OS', 'android');
  Object.assign(mockPhone, {
    confirms: true,
    save: async () => ({ saved: true, name: 'flust.flustbackup' }),
    seal: async () => new Uint8Array(4),
    open: async () => new Uint8Array(4),
    pick: async () => new Uint8Array(4),
    picks: 0,
  });
  eraseAll.mockClear();
  restored.mockClear().mockResolvedValue(ok(undefined));
  checks.mockClear().mockResolvedValue(ok({ createdAt: MADE_AT }));
});
afterEach(() => {
  jest.restoreAllMocks();
  Dimensions.set(initial);
});

describe('the backup', () => {
  const SAVE = 'Save the backup';

  it('says before anything that no one opens it without the passphrase', async () => {
    await open('/backup');
    expect(screen.getByRole('header', { name: 'Backup' })).toBeOnTheScreen();
    expect(
      screen.getByText(/^Keep your passphrase safe\. Without it, no one can open the backup\.$/),
    ).toBeOnTheScreen();
    expect(button(SAVE)).toBeDisabled();
  });

  it('counts what is missing, then says when the two differ', async () => {
    await open('/backup');
    await fill('four easy', '');
    expect(screen.getByText('3 more characters.')).toBeOnTheScreen();
    expect(button(SAVE)).toBeDisabled();
    await fill(PASSPHRASE, 'four easy wordz');
    expect(screen.getByText("The two passphrases aren't the same.")).toBeOnTheScreen();
    expect(button(SAVE)).toBeDisabled();
    await fill();
    expect(screen.queryByText("The two passphrases aren't the same.")).toBeNull();
    expect(button(SAVE)).toBeEnabled();
  });

  it('shows and hides both passphrases together, from either field', async () => {
    await open('/backup');
    await fill();
    const hidden = () =>
      ['Passphrase', 'Confirm the passphrase'].map(
        (label) => screen.getByLabelText(label).props.secureTextEntry as boolean,
      );
    expect(hidden()).toEqual([true, true]);
    await press('Show the passphrase');
    expect(hidden()).toEqual([false, false]);
    const [first] = screen.getAllByRole('button', { name: 'Hide the passphrase' });
    await fireEvent.press(first as NonNullable<typeof first>);
    expect(hidden()).toEqual([true, true]);
  });

  it('holds every way out while it is made, then says where the file is', async () => {
    let release: () => void = () => undefined;
    mockPhone.seal = async () => {
      await new Promise<void>((resolve) => (release = resolve));
      return new Uint8Array(4);
    };
    await open('/backup');
    await fill();
    await press(SAVE);
    for (const name of ['Backing up', 'Cancel', 'Back']) expect(button(name)).toBeDisabled();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await act(async () => release());
    await settle();
    expect(screen.getByRole('header', { name: 'Backup saved' })).toBeOnTheScreen();
    // It takes the place of the form, so a screen reader hears it.
    expect(announce).toHaveBeenCalledWith('Backup saved', { queue: true });
    expect(screen.getByText('The file flust.flustbackup is in the chosen folder.')).toBeTruthy();
  });

  it.each<[string, Partial<typeof mockPhone>, RegExp]>([
    ['is not confirmed', { confirms: false }, /^No backup was made\.$/],
    ['is not encrypted', { seal: failsWith('derivation-failed') }, /^The encryption didn't work\./],
    ['is not saved', { save: failsWith('write-failed') }, /^The backup wasn't saved\./],
    ['is not checked', { save: failsWith('left-unchecked') }, /A new file may be in the folder/],
    ['costs an older file', { save: failsWith('older-file-lost') }, /that file is lost too\./],
    [
      'is too large to restore',
      { seal: async () => new Uint8Array(MAX_BACKUP_BYTES + 1) },
      /^This backup would be too large to restore\. .* flust won't be able to restore them\.$/,
    ],
  ])('says so when it %s, and can be tried again', async (_, phone, text) => {
    Object.assign(mockPhone, phone);
    await open('/backup');
    await fill();
    await press(SAVE);
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(button(SAVE)).toBeEnabled();
  });

  it('keeps no passphrase in memory once it is saved', async () => {
    await open('/backup');
    await fill();
    expect(checkPassphrase).toHaveBeenLastCalledWith(PASSPHRASE, PASSPHRASE);
    await press(SAVE);
    expect(screen.getByRole('header', { name: 'Backup saved' })).toBeOnTheScreen();
    expect(checkPassphrase).toHaveBeenLastCalledWith('', '');
  });

  it('says no more what failed before at the next try', async () => {
    mockPhone.save = failsWith('write-failed');
    await open('/backup');
    await fill();
    await press(SAVE);
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    const place = held<Saved>({ saved: true, name: null });
    mockPhone.save = place.task;
    await press(SAVE);
    expect(screen.queryByRole('alert')).toBeNull();
    await place.release();
  });

  it('is as it was once the dialog is closed', async () => {
    mockPhone.save = async () => ({ saved: false });
    await open('/backup');
    await fill();
    await press(SAVE);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button(SAVE)).toBeEnabled();
  });
});

describe('the restore', () => {
  const REPLACES = 'The backup replaces everything flust holds.';
  async function choose(started = true) {
    await open('/restore', { started });
    await press('Choose the file');
  }

  it('says what it replaces only where there is something to lose', async () => {
    await open('/restore');
    expect(screen.getByText(REPLACES)).toBeOnTheScreen();
    expect(screen.queryByLabelText('Passphrase')).toBeNull();
    await screen.unmount();
    await open('/restore', { started: false });
    expect(screen.queryByText(REPLACES)).toBeNull();
  });

  it('asks for the passphrase of the chosen file, and can take another one', async () => {
    await choose();
    expect(screen.getByText('File chosen')).toBeOnTheScreen();
    expect(screen.getByText(REPLACES)).toBeOnTheScreen();
    expect(button('Restore')).toBeDisabled();
    await press('Choose another file');
    expect(mockPhone.picks).toBe(2);
    await type('Passphrase', PASSPHRASE);
    expect(button('Restore')).toBeEnabled();
  });

  it('asks once more before it replaces anything, with the loss named', async () => {
    await choose();
    await type('Passphrase', PASSPHRASE);
    await press('Restore');
    expect(
      screen.getByText('Your journey, your journal and the rest of your data will be lost.'),
    ).toBeOnTheScreen();
    expect(restored).not.toHaveBeenCalled();
    await press('Replace');
    expect(restored).toHaveBeenCalledTimes(1);
  });

  it('asks nothing more on a phone with no data, not even who holds the phone', async () => {
    mockPhone.confirms = false;
    await choose(false);
    expect(mockPhone.picks).toBe(1);
    await type('Passphrase', PASSPHRASE);
    await press('Restore');
    expect(restored).toHaveBeenCalledTimes(1);
  });

  it.each<[string, () => void, RegExp]>([
    [
      'a wrong passphrase',
      () => (mockPhone.open = failsWith('wrong-passphrase-or-damaged')),
      /^The passphrase doesn't match/,
    ],
    ['another file', () => (mockPhone.open = failsWith('not-a-backup')), /isn't a flust backup/],
    ['a newer flust', () => (mockPhone.open = failsWith('unknown-version')), /Update flust/],
    ['no memory left', () => (mockPhone.open = failsWith('derivation-failed')), /free some memory/],
    [
      'no memory left for the file',
      () => (mockPhone.open = failsWith('out-of-memory')),
      /^Your phone doesn't have enough memory left/,
    ],
    ['a refused content', () => restored.mockResolvedValue(err('refused')), /can't read this/],
    [
      'a failure of the phone',
      () => restored.mockResolvedValue(err('storage-failed')),
      /^The restore didn't work/,
    ],
  ])('says so after %s, and can be tried again', async (_, fail, text) => {
    fail();
    await choose(false);
    await type('Passphrase', PASSPHRASE);
    await press('Restore');
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(button('Restore')).toBeEnabled();
  });

  it('hides the passphrase at first, and shows it from the button in its field', async () => {
    await choose();
    await type('Passphrase', PASSPHRASE);
    const hidden = () => screen.getByLabelText('Passphrase').props.secureTextEntry as boolean;
    expect(hidden()).toBe(true);
    await press('Show the passphrase');
    expect(hidden()).toBe(false);
    await press('Hide the passphrase');
    expect(hidden()).toBe(true);
  });

  it('disables every button while it runs, and drops the line of the try before', async () => {
    mockPhone.open = failsWith('wrong-passphrase-or-damaged');
    await choose(false);
    await type('Passphrase', PASSPHRASE);
    await press('Restore');
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    const file = held(new Uint8Array(4));
    mockPhone.open = file.task;
    await press('Restore');
    expect(screen.queryByRole('alert')).toBeNull();
    for (const name of ['Restoring', 'Choose another file', 'Cancel', 'Back']) {
      expect(button(name)).toBeDisabled();
    }
    await file.release();
  });

  it('has the danger color where it replaces data, and only there', async () => {
    const { colors } = (await renderHook(useTheme)).result.current;
    const surface = () =>
      StyleSheet.flatten<TextStyle>(button('Restore').props.style as TextStyle)?.backgroundColor;
    await choose();
    await type('Passphrase', PASSPHRASE);
    expect(surface()).toBe(colors.danger);
    await press('Restore');
    expect(colorOf('Replace')).toEqual([colors.danger]);
    await screen.unmount();
    await choose(false);
    await type('Passphrase', PASSPHRASE);
    expect(surface()).toBe(colors.accent);
  });

  it('opens no dialog when the phone does not confirm', async () => {
    mockPhone.confirms = false;
    await choose();
    expect(mockPhone.picks).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing was changed.');
  });
});

describe('the check of a backup', () => {
  async function choose(i18n = english) {
    await open('/check-backup', { i18n });
    await press(i18n === french ? 'Choisir le fichier' : 'Choose the file');
  }
  async function check() {
    await choose();
    await type('Passphrase', PASSPHRASE);
    await press('Check');
  }

  it('says first that it changes nothing, with nothing red', async () => {
    const { colors } = (await renderHook(useTheme)).result.current;
    await open('/check-backup');
    expect(screen.getByRole('header', { name: 'Check a backup' })).toBeOnTheScreen();
    expect(screen.getByText(/without changing your data\.$/)).toBeOnTheScreen();
    await press('Choose the file');
    expect(button('Check')).toBeDisabled();
    await type('Passphrase', PASSPHRASE);
    expect(button('Check')).toBeEnabled();
    for (const name of ['danger', 'dangerSurface'] as const) {
      expect(drawn()).not.toContain(colors[name]);
    }
  });

  it('asks nothing more, then says what was checked and when the backup was made', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions');
    await check();
    expect(checks).toHaveBeenCalledTimes(1);
    expect(restored).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Backup checked' })).toBeOnTheScreen();
    expect(announce).toHaveBeenCalledWith('Backup checked', { queue: true });
    expect(
      screen.getByText('It opens with your passphrase, and flust can restore it.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('It was made on Saturday, December 12, 2026.')).toBeOnTheScreen();
    await press('Done');
    expect(screen).toHavePathname('/data');
  });

  it('keeps neither the file nor its passphrase in memory once it is checked', async () => {
    const kept = () => {
      const last = jest.mocked(useBackupFile).mock.results.at(-1);
      const { file, passphrase } = last?.value as ReturnType<typeof useBackupFile>;
      return { file, passphrase };
    };
    await choose();
    await type('Passphrase', PASSPHRASE);
    expect(kept()).toEqual({ file: new Uint8Array(4), passphrase: PASSPHRASE });
    await press('Check');
    expect(screen.getByRole('header', { name: 'Backup checked' })).toBeOnTheScreen();
    expect(kept()).toEqual({ file: null, passphrase: '' });
  });

  it('says nothing of the date when the backup holds none', async () => {
    checks.mockResolvedValue(ok({ createdAt: null }));
    await check();
    expect(screen.getByRole('header', { name: 'Backup checked' })).toBeOnTheScreen();
    expect(screen.queryByText(/made on/)).toBeNull();
  });

  it.each<[string, () => void, RegExp]>([
    [
      'a wrong passphrase',
      () => (mockPhone.open = failsWith('wrong-passphrase-or-damaged')),
      /^The passphrase doesn't match, or the file is damaged\.$/,
    ],
    ['another file', () => (mockPhone.open = failsWith('not-a-backup')), /isn't a flust backup/],
    ['a newer flust', () => (mockPhone.open = failsWith('unknown-version')), /Update flust/],
    ['a newer schema', () => checks.mockResolvedValue(err('too-new')), /Update flust/],
    ['no memory left', () => (mockPhone.open = failsWith('derivation-failed')), /free some memory/],
    [
      'a refused content',
      () => checks.mockResolvedValue(err('refused')),
      /^The backup opens, but flust can't restore it\.$/,
    ],
    [
      'a failure of the phone',
      () => checks.mockResolvedValue(err('storage-failed')),
      /^The check didn't work\. Try again\.$/,
    ],
  ])('says so after %s, and can be tried again', async (_, fail, text) => {
    fail();
    await check();
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(button('Check')).toBeEnabled();
    mockPhone.open = async () => new Uint8Array(4);
    checks.mockResolvedValue(ok({ createdAt: MADE_AT }));
    await press('Check');
    expect(screen.getByRole('header', { name: 'Backup checked' })).toBeOnTheScreen();
  });

  it('is as it was once the dialog is closed', async () => {
    const closed = held<Uint8Array | null>(null);
    Object.assign(mockPhone, { pick: closed.task });
    await choose();
    expect(button('Reading the file')).toBeDisabled();
    await closed.release();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(button('Choose the file')).toBeEnabled();
    expect(screen.queryByLabelText('Passphrase')).toBeNull();
  });

  it('opens no dialog when the phone does not confirm', async () => {
    mockPhone.confirms = false;
    await choose();
    expect(mockPhone.picks).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent('No backup was checked.');
  });

  it('runs once for two taps, with every button disabled until it ends', async () => {
    const opened = jest.fn();
    const file = held(new Uint8Array(4));
    mockPhone.open = () => {
      opened();
      return file.task();
    };
    await choose();
    await type('Passphrase', PASSPHRASE);
    const { onClick } = button('Check').props as { onClick: (event: object) => void };
    // Both taps come before the screen is drawn again.
    await act(async () => {
      onClick({ nativeEvent: {} });
      onClick({ nativeEvent: {} });
    });
    expect(opened).toHaveBeenCalledTimes(1);
    for (const name of ['Checking', 'Choose another file', 'Cancel', 'Back']) {
      expect(button(name)).toBeDisabled();
    }
    await file.release();
    await settle();
    expect(checks).toHaveBeenCalledTimes(1);
  });

  it('says it in French, with the date as flust writes it', async () => {
    await choose(french);
    await type('Phrase de passe', PASSPHRASE);
    await press('Vérifier');
    expect(
      screen.getByText("Elle s'ouvre avec ta phrase de passe, et flust peut la restaurer."),
    ).toBeOnTheScreen();
    expect(screen.getByText('Elle date du samedi 12 décembre 2026.')).toBeOnTheScreen();
  });
});

describe('the export', () => {
  it('says what it holds, that it is in clear, and where it may go', async () => {
    await open('/export');
    expect(
      screen.getByText("A file you can read anywhere, but that flust can't restore."),
    ).toBeOnTheScreen();
    // Screen readers skip the checks: the header says what the rows are.
    const held = [
      'What it holds',
      'Journey, urges and lapses',
      'Journal and check-ins',
      'Reasons, plans and hard moments',
    ];
    expect(screen.getByRole('header', { name: held[0] })).toBeOnTheScreen();
    const places = held.map((text) => drawn().indexOf(text));
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    const warning = screen.getByText(/^This file isn't encrypted\. Anyone/);
    for (const fact of [/can read it/, /may sync online/, /won't be able to delete it/]) {
      expect(warning).toHaveTextContent(fact);
    }
    // First, so that large text does not push it out of view.
    expect(drawn().indexOf('may sync online')).toBeLessThan(drawn().indexOf('What it holds'));
    await press('To change phones');
    expect(screen).toHavePathname('/backup');
  });

  it('asks once more, then says that the file is not protected', async () => {
    await open('/export');
    await press('Export');
    expect(screen.getByRole('header', { name: 'Export without encryption?' })).toBeOnTheScreen();
    expect(screen.getByText("The file isn't encrypted, and may sync online.")).toBeOnTheScreen();
    await press('Export');
    expect(screen.getByRole('header', { name: 'Export saved' })).toBeOnTheScreen();
    expect(screen.getByText(/^It isn't protected\./)).toBeOnTheScreen();
  });

  it.each<[string, Partial<typeof mockPhone>, RegExp]>([
    ['is not confirmed', { confirms: false }, /^Nothing was exported\.$/],
    ['is not saved', { save: failsWith('write-failed') }, /no file was kept/],
    [
      'is not checked',
      { save: failsWith('left-unchecked') },
      /An incomplete file may be in the folder you chose, in clear/,
    ],
    ['costs an older file', { save: failsWith('older-file-lost') }, /that file is lost too\./],
  ])('says so when it %s', async (_, phone, text) => {
    Object.assign(mockPhone, phone);
    await open('/export');
    await press('Export');
    await press('Export');
    expect(screen.getByRole('alert')).toHaveTextContent(text);
    expect(button('Export')).toBeEnabled();
  });
});

describe('the export while it is saved', () => {
  it('disables every button, the row to the backup too, and drops the line before', async () => {
    mockPhone.save = failsWith('write-failed');
    await open('/export');
    await press('Export');
    await press('Export');
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    const place = held<Saved>({ saved: false });
    mockPhone.save = place.task;
    await press('Export');
    await press('Export');
    expect(screen.queryByRole('alert')).toBeNull();
    for (const name of ['Exporting', 'Cancel', 'Back']) expect(button(name)).toBeDisabled();
    expect(screen.getByRole('button', { name: /^To change phones/ })).toBeDisabled();
    await place.release();
  });

  it('waits on the iPhone for the sheet to be gone', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const save = jest.fn(mockPhone.save);
    mockPhone.save = save;
    await open('/export');
    await press('Export');
    const { onDismiss } = screen.container.queryAll(({ props }) => 'onDismiss' in props)[0]
      ?.props as { onDismiss: () => void };
    await press('Export');
    expect(save).not.toHaveBeenCalled();
    expect(button('Exporting')).toBeDisabled();
    await act(async () => onDismiss());
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('the erase', () => {
  it('says what goes, that it is permanent, and that a lapse never needs it', async () => {
    await open('/erase');
    expect(
      screen.getByText('Everything flust holds will be deleted from this phone.'),
    ).toBeTruthy();
    expect(
      screen.getByText("This is permanent. You'll only be able to get back what is in a backup."),
    ).toBeOnTheScreen();
    expect(screen.getByText(/lapse, you can keep everything/)).toBeOnTheScreen();
  });

  // docs/decisions/0040-filter-delay.md and 0060-discreet-mode.md, and 0057-ios-content-filter.md.
  it.each([
    ['android', 'The filter and the app icon stay as they are.', /deleted\. This is permanent\.$/],
    [
      'ios',
      'If the filter, app blocking or the setting that keeps apps from being deleted is on, it is turned off too.',
      /permanent\. If the filter, app blocking or the setting/,
    ],
  ] as const)('says what becomes of the filter on %s', async (os, line, message) => {
    jest.replaceProperty(Platform, 'OS', os);
    await open('/erase');
    expect(screen.getByText(line)).toBeOnTheScreen();
    await press('Erase your data');
    expect(screen.getByText(message)).toBeOnTheScreen();
  });

  it('erases only once it is confirmed', async () => {
    await open('/erase');
    await press('Erase your data');
    expect(
      screen.getByText('Everything flust holds will be deleted. This is permanent.'),
    ).toBeOnTheScreen();
    expect(eraseAll).not.toHaveBeenCalled();
    await press('Cancel');
    await press('Erase your data');
    await press('Erase everything');
    expect(eraseAll).toHaveBeenCalledTimes(1);
  });

  it('has the danger color on what erases', async () => {
    const { colors } = (await renderHook(useTheme)).result.current;
    await open('/erase');
    await press('Erase your data');
    // The title of the screen, then the button of the sheet.
    expect(colorOf('Erase everything')).toEqual([colors.text, colors.danger]);
    expect(colorOf('Cancel')).not.toContain(colors.danger);
  });

  // Violet is for what goes well.
  it('has no violet', async () => {
    const { colors } = (await renderHook(useTheme)).result.current;
    await open('/erase');
    expect(drawn()).toContain(colors.dangerSurface);
    for (const name of ['accent', 'accentText', 'accentSurface'] as const) {
      expect(drawn()).not.toContain(colors[name]);
    }
  });
});

describe('what the person must know, in French', () => {
  it.each<[string, string | null, RegExp[]]>([
    [
      '/backup',
      null,
      [/^Garde bien ta phrase.*Sans elle, personne ne peut ouvrir la sauvegarde\.$/],
    ],
    [
      '/export',
      'Exporter',
      [
        /mais que flust ne peut pas restaurer\.$/,
        /^Ce fichier n'est pas chiffré\. Toute personne qui l'ouvre peut le lire\./,
        /en ligne, et flust ne pourra plus l'effacer\.$/,
        /^Parcours, envies et écarts$/,
        /^Raisons, plans et moments à risque$/,
        /^Le fichier n'est pas chiffré, et peut se synchroniser en ligne\.$/,
      ],
    ],
    [
      '/erase',
      'Effacer tes données',
      [
        /^C'est définitif\. Tu pourras retrouver seulement ce qui est dans une sauvegarde\.$/,
        /^Le filtre et l'icône de l'app restent comme ils sont\.$/,
        /^Tout ce que contient flust sera supprimé\. C'est définitif\.$/,
      ],
    ],
    ['/restore', null, [/^La sauvegarde remplace tout ce que contient flust\.$/]],
  ])('is said on %s', async (route, action, facts) => {
    await open(route, { i18n: french });
    if (action !== null) await press(action);
    for (const fact of facts) expect(screen.getByText(fact)).toBeOnTheScreen();
  });

  it('is said once more before a restore', async () => {
    await open('/restore', { i18n: french });
    await press('Choisir le fichier');
    await type('Phrase de passe', PASSPHRASE);
    await press('Restaurer');
    expect(
      screen.getByText('Ton parcours, ton journal et le reste de tes données seront perdus.'),
    ).toBeOnTheScreen();
  });
});

describe('while the work runs', () => {
  const works = {
    backup: async () => {
      await fill();
      await press('Save the backup');
    },
    export: async () => {
      await press('Export');
      await press('Export');
    },
    restore: async () => {
      await press('Choose the file');
    },
    'check-backup': async () => {
      await press('Choose the file');
    },
  };

  it.each(['backup', 'export', 'restore', 'check-backup'] as const)(
    "holds the system's back and its gesture on the %s screen",
    async (name) => {
      const file = held(new Uint8Array(4));
      const place = held<Saved>({ saved: false });
      mockPhone.pick = file.task;
      mockPhone.save = place.task;
      await open('/data');
      await act(async () => goTo(`/${name}`));
      await settle();
      expect(gestureHeld()).toBe(false);
      await works[name]();
      expect(gestureHeld()).toBe(true);
      await systemBack();
      expect(screen).toHavePathname(`/${name}`);
      await file.release();
      await place.release();
      await settle();
      expect(gestureHeld()).toBe(false);
      await systemBack();
      expect(screen).toHavePathname('/data');
    },
  );
});

describe('at 320 points and a text scale of 2.0', () => {
  beforeEach(() => setWindow(711, 2, 320));

  it.each([
    ['/backup', 'Save the backup'],
    ['/export', 'Export'],
    ['/erase', 'Erase your data'],
    ['/restore', 'Choose the file'],
    ['/check-backup', 'Choose the file'],
  ])('keeps the main action of %s out of the scroll', async (route, name) => {
    await open(route);
    expect(inScroll(button(name))).toBe(false);
  });

  it.each(['/backup', '/restore', '/check-backup', '/export', '/erase'])(
    'shows a sign over the buttons of %s while there is more under them',
    async (route) => {
      await open(route);
      const sign = () => screen.queryByTestId('more-below', { includeHiddenElements: true });
      const [scroll] = screen.container.queryAll(({ type }) => type === 'RCTScrollView');
      if (scroll === undefined) throw new Error('Expected a scroll');
      const layout = { x: 0, y: 0, width: 320, height: 400 };
      expect(sign()).toBeNull();
      await fireEvent(scroll, 'layout', { nativeEvent: { layout } });
      await fireEvent(scroll, 'contentSizeChange', 320, 900);
      expect(sign()).not.toBeNull();
      await fireEvent(scroll, 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 500 } } });
      expect(sign()).toBeNull();
    },
  );

  it('puts a long failure in the scroll, so that it pushes no button out', async () => {
    mockPhone.save = failsWith('left-unchecked');
    await open('/backup');
    await fill();
    await press('Save the backup');
    expect(inScroll(screen.getByRole('alert'))).toBe(true);
    await screen.unmount();
    setWindow(844, 1);
    await open('/backup');
    await fill();
    await press('Save the backup');
    expect(inScroll(screen.getByRole('alert'))).toBe(false);
  });

  // The system dialog closes the keyboard, which comes back with the field that had the focus.
  it.each(['backup', 'restore'] as const)(
    'keeps the failure of the %s in view as the keyboard comes back, until a field is touched',
    async (name) => {
      const listeners: (() => void)[] = [];
      jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
        if (event === 'keyboardDidShow') listeners.push(listener as () => void);
        return { remove: () => undefined };
      });
      const keyboardShows = () => act(async () => listeners.forEach((listener) => listener()));
      const { scrollTo, scrollToEnd } = fakePlaces({ y: 700, height: 59 });
      mockPhone.save = failsWith('write-failed');
      mockPhone.open = failsWith('derivation-failed');
      await open(`/${name}`, { started: name === 'backup' });
      if (name === 'restore') await press('Choose the file');
      await type('Passphrase', PASSPHRASE);
      if (name === 'backup') await type('Confirm the passphrase', PASSPHRASE);
      const field = screen.getByLabelText('Passphrase');
      const cursor = { nativeEvent: { selection: { start: 15, end: 15 } } };
      await fireEvent(scrollOf(field), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 280, height: 300 } },
      });
      await fireEvent(field, 'focus', { nativeEvent: {} });
      await fireEvent(field, 'selectionChange', cursor);
      expect(scrollToEnd).not.toHaveBeenCalled();
      await press(name === 'backup' ? 'Save the backup' : 'Restore');
      expect(screen.getByRole('alert')).toBeOnTheScreen();
      expect(scrollToEnd).toHaveBeenCalled();

      scrollTo.mockClear();
      scrollToEnd.mockClear();
      await fireEvent(field, 'blur', { nativeEvent: {} });
      await fireEvent(field, 'focus', { nativeEvent: {} });
      await keyboardShows();
      expect(scrollToEnd).toHaveBeenCalled();
      expect(scrollTo).not.toHaveBeenCalled();

      scrollToEnd.mockClear();
      await fireEvent(field, 'pressIn', { nativeEvent: {} });
      await keyboardShows();
      await fireEvent(field, 'selectionChange', cursor);
      expect(scrollToEnd).not.toHaveBeenCalled();
    },
  );

  it('shows the failure of the export, at the end of the scroll', async () => {
    const { scrollToEnd } = fakePlaces({ y: 700, height: 59 });
    mockPhone.save = failsWith('write-failed');
    await open('/export');
    await press('Export');
    expect(scrollToEnd).not.toHaveBeenCalled();
    await press('Export');
    expect(inScroll(screen.getByRole('alert'))).toBe(true);
    expect(scrollToEnd).toHaveBeenCalled();
  });

  it('scrolls the title and drops "Cancel" while the keyboard is there', async () => {
    const listeners: Record<string, (() => void)[]> = {};
    const tell = (event: string) =>
      act(async () => listeners[event]?.forEach((listener) => listener()));
    jest.spyOn(Keyboard, 'addListener').mockImplementation((event, listener) => {
      (listeners[event] ??= []).push(listener as () => void);
      return { remove: () => undefined };
    });
    await open('/backup');
    expect(inScroll(screen.getByRole('header', { name: 'Backup' }))).toBe(true);
    expect(button('Cancel')).toBeOnTheScreen();
    await tell('keyboardDidShow');
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(button('Back')).toBeEnabled();
    await tell('keyboardDidHide');
    expect(button('Cancel')).toBeOnTheScreen();
  });
});
