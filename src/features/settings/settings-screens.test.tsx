import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import type { PropsWithChildren } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Text } from 'react-native';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseTrustedPerson } from '@/domain/trusted-person';
import { BackupScreen } from '@/features/backup/backup-screen';
import { ExportScreen } from '@/features/export/export-screen';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { onReminderSyncRequest } from '@/features/reminders/sync-requests';
import { CheckScreen } from '@/features/restore/check-screen';
import { RestoreScreen } from '@/features/restore/restore-screen';
import { DataScreen } from '@/features/settings/data-screen';
import { EraseScreen } from '@/features/settings/erase-screen';
import { LanguageScreen } from '@/features/settings/language-screen';
import { LicensesScreen } from '@/features/settings/licenses-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { SettingsScreen } from '@/features/settings/settings-screen';
import {
  CheckBackupContext,
  EraseAllContext,
  RestoreContext,
  StorageContext,
} from '@/features/storage/storage-context';
import { i18n } from '@/lib/i18n';
import { journeyOf, unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{}],
}));

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/reminders/notifier', () => ({
  notifier: { getPermission: async () => ({ granted: true, canAskAgain: true }) },
}));
jest.mock('@/data/native/backup-native', () => ({ backupNative: {} }));
jest.mock('@/data/native/file-dialogs', () => ({ fileDialogs: {} }));
jest.mock('@/features/shared/flust-privacy', () => ({
  flustPrivacy: { elapsedMs: () => 1_000, identity: async () => 'default' },
}));
// The filter exists on this phone.
jest.mock('expo', () => {
  const actual = jest.requireActual<typeof import('expo')>('expo');
  const { createFakeScreenTime } = jest.requireActual<
    typeof import('@test/fakes/fake-screen-time')
  >('@test/fakes/fake-screen-time');
  const { native } = createFakeScreenTime();
  return {
    ...actual,
    requireOptionalNativeModule: (name: string) =>
      name === 'FlustFilter' ? native : actual.requireOptionalNativeModule(name),
  };
});

let storage: Storage;
const lock = {
  settings: { enabled: false, delay: 0 },
  security: { kind: 'none' },
  locked: false,
} as LockApi;
const session = { journey: journeyOf(0) } as Session;

const Destination = () => <Text>Destination</Text>;

async function open(route: string, prepare?: (opened: Storage) => Promise<unknown>) {
  storage = unwrap(await openStorage(createFakeStorage().deps));
  await prepare?.(storage);
  const wrapper = ({ children }: PropsWithChildren) => (
    <I18nextProvider i18n={i18n}>
      <LockContext value={lock}>
        <SessionContext value={session}>
          <StorageContext value={storage}>
            <EraseAllContext value={jest.fn()}>
              <RestoreContext value={jest.fn()}>
                <CheckBackupContext value={jest.fn()}>{children}</CheckBackupContext>
              </RestoreContext>
            </EraseAllContext>
          </StorageContext>
        </SessionContext>
      </LockContext>
    </I18nextProvider>
  );
  await renderRouter(
    {
      data: DataScreen,
      language: LanguageScreen,
      licenses: LicensesScreen,
      backup: BackupScreen,
      restore: RestoreScreen,
      'check-backup': CheckScreen,
      export: ExportScreen,
      erase: EraseScreen,
      settings: SettingsScreen,
      'reasons-and-plans': Destination,
      'trusted-person': Destination,
      reminders: Destination,
      appearance: Destination,
      filter: Destination,
      'lock-settings': Destination,
      discreet: Destination,
      help: Destination,
      about: Destination,
    },
    { initialUrl: route, wrapper },
  );
  await act(async () => undefined);
}

const pressRadio = (name: string) =>
  act(async () => fireEvent.press(screen.getByRole('radio', { name })));

afterEach(async () => {
  await act(async () => i18n.changeLanguage('en'));
});

it.each([
  ['Backup', 'backup'],
  ['Restore a backup', 'restore'],
  ['Check a backup', 'check-backup'],
  ['Export your data', 'export'],
  ['Erase everything', 'erase'],
])('opens %s from the data screen', async (name, route) => {
  await open('/data');
  await act(async () => fireEvent.press(screen.getByRole('button', { name })));
  expect(screen).toHavePathname(`/${route}`);
});

it.each(['backup', 'restore', 'check-backup', 'export', 'erase'])(
  'goes back to the data screen from %s, even with nothing under it',
  async (route) => {
    await open(`/${route}`);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Back' })));
    expect(screen).toHavePathname('/data');
  },
);

it.each([
  ['Reasons and plans', 'reasons-and-plans'],
  ['Trusted person', 'trusted-person'],
  ['Reminders', 'reminders'],
  ['Language', 'language'],
  ['Appearance', 'appearance'],
  ['Filter', 'filter'],
  ['App lock', 'lock-settings'],
  ['Discreet mode', 'discreet'],
  ['Your data', 'data'],
  ['Need help?', 'help'],
  ['About', 'about'],
])('opens the screen of %s from the settings', async (name, route) => {
  await open('/settings');
  const row = screen.getByRole('button', {
    name: new RegExp(`^${name.replace('?', '\\?')}(, |$)`),
  });
  await act(async () => fireEvent.press(row));
  expect(screen).toHavePathname(`/${route}`);
});

it('says in the settings that there is a trusted person, not who', async () => {
  const written = { name: 'Zoélie', number: '06 39 98 01 23', message: '' };
  await open('/settings', ({ trustedPerson }) =>
    trustedPerson.save(unwrap(parseTrustedPerson(written))),
  );
  expect(screen.getByRole('button', { name: 'Trusted person, Added' })).toBeOnTheScreen();
  expect(screen.queryByText(/Zoélie|39 98/)).toBeNull();
});

it('says nothing beside the trusted person when there is nobody', async () => {
  await open('/settings');
  expect(screen.getByRole('button', { name: 'Trusted person' })).toBeOnTheScreen();
});

it('asks for the reminders to be planned again in the new language', async () => {
  const languages: string[] = [];
  const stop = onReminderSyncRequest(() => languages.push(i18n.language));
  await open('/language');
  await pressRadio('Français');
  expect(languages).toEqual(['fr']);
  stop();
});

it('stores the language, applies it at once, and stays on its screen', async () => {
  await open('/language');
  expect(screen.getByRole('radio', { name: 'Device language' })).toBeChecked();
  await pressRadio('Français');

  expect(screen.getByRole('radio', { name: 'Français' })).toBeChecked();
  expect(screen.getByRole('header', { name: 'Langue' })).toBeOnTheScreen();
  expect(unwrap(await storage.settings.loadLanguage())).toBe('fr');
});

it('shows the licenses of the lists first, then those of the libraries', async () => {
  await open('/licenses');
  expect(screen.getByRole('radio', { name: 'Filter lists' })).toBeChecked();
  const list = screen.getAllByRole('button', { name: /, / })[0];
  await pressRadio('App libraries');

  expect(screen.getByRole('radio', { name: 'App libraries' })).toBeChecked();
  expect(screen.getAllByRole('button', { name: /, / })[0]).not.toBe(list);
  expect(screen.getAllByRole('button', { name: /, \d+\.\d+/ }).length).toBeGreaterThan(0);
});
