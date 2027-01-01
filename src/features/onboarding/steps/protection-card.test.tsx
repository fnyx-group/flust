import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import type { Protection } from '@/domain/onboarding';
import { err } from '@/domain/result';
import { authenticate, type DeviceSecurity } from '@/features/lock/local-auth';
import { LockContext, type LockApi } from '@/features/lock/lock-context';
import { ProtectionCard } from '@/features/onboarding/steps/protection-card';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { createFakeStorage } from '@test/fakes/fake-storage';

const mockPhone = {
  permission: { granted: false, canAskAgain: true },
  answer: { granted: true, canAskAgain: false },
  asked: 0,
};
jest.mock('@/features/reminders/notifier', () => ({
  notifier: {
    getPermission: async () => mockPhone.permission,
    requestPermission: async () => {
      mockPhone.asked += 1;
      return mockPhone.answer;
    },
  },
}));
jest.mock('@/features/lock/local-auth', () => ({ authenticate: jest.fn() }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ uses24hourClock: true }],
}));

const english = createI18n('en');
const LOCK = /^Lock/;
const REMINDER = 'Evening check-in';
const chosen: Protection[] = [];
let storage: Storage;

async function show(initial: Protection = { lock: false, checkInReminder: false }) {
  chosen.length = 0;
  const security: DeviceSecurity = { kind: 'passcode' };
  const lock = {
    security,
    refreshSecurity: async () => security,
    withSystemScreen: (task: () => Promise<unknown>) => task(),
  } as Partial<LockApi> as LockApi;
  function Card() {
    const [protection, setProtection] = useState(initial);
    return (
      <ProtectionCard
        protection={protection}
        disabled={false}
        onAsk={(task) => void task()}
        onChange={(next) => {
          const all = { ...protection, ...next };
          chosen.push(all);
          setProtection(all);
        }}
      />
    );
  }
  await render(
    <I18nextProvider i18n={english}>
      <LockContext value={lock}>
        <StorageContext value={storage}>
          <Card />
        </StorageContext>
      </LockContext>
    </I18nextProvider>,
  );
}

const toggle = (name: string | RegExp) => screen.getByRole('switch', { name });
async function press(name: string | RegExp) {
  await fireEvent.press(toggle(name));
  await act(async () => undefined);
}

beforeEach(async () => {
  storage = unwrap(await openStorage(createFakeStorage().deps));
  Object.assign(mockPhone, {
    permission: { granted: false, canAskAgain: true },
    answer: { granted: true, canAskAgain: false },
    asked: 0,
  });
  jest.mocked(authenticate).mockReset().mockResolvedValue('success');
});
afterEach(() => jest.restoreAllMocks());

it('keeps the lock and the reminder once the phone has agreed to each', async () => {
  await show();
  await press(LOCK);
  expect(authenticate).toHaveBeenCalledTimes(1);
  expect(toggle(LOCK)).toBeChecked();
  await press(REMINDER);
  expect(mockPhone.asked).toBe(1);
  expect(toggle(REMINDER)).toBeChecked();
  expect(chosen.at(-1)).toEqual({ lock: true, checkInReminder: true });
  expect(screen.queryByRole('alert')).toBeNull();
});

it('asks for nothing when notifications are allowed already', async () => {
  mockPhone.permission = { granted: true, canAskAgain: false };
  await show();
  await press(REMINDER);
  expect(mockPhone.asked).toBe(0);
  expect(toggle(REMINDER)).toBeChecked();
});

it('turns each one off without asking, and leaves the other', async () => {
  await show({ lock: true, checkInReminder: true });
  await press(LOCK);
  expect(chosen).toEqual([{ lock: false, checkInReminder: true }]);
  await press(REMINDER);
  expect(chosen.at(-1)).toEqual({ lock: false, checkInReminder: false });
  expect(authenticate).not.toHaveBeenCalled();
  expect(mockPhone.asked).toBe(0);
});

describe('stays off and says why', () => {
  afterEach(() => expect(chosen).toEqual([]));

  it('when the person is not confirmed', async () => {
    jest.mocked(authenticate).mockResolvedValueOnce('cancelled');
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await show();
    await press(LOCK);
    expect(toggle(LOCK)).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('The lock stays off.');
    expect(announce).toHaveBeenCalledWith('The lock stays off.');
  });

  // Android reads as refused from the moment the prompt shows, so that it waits is stored first.
  it('when that the prompt waits for an answer cannot be stored', async () => {
    jest.spyOn(storage.reminders, 'savePromptOpen').mockResolvedValue(err('storage-failed'));
    await show();
    await press(REMINDER);
    expect(mockPhone.asked).toBe(0);
    expect(screen.getByRole('alert')).toHaveTextContent("That wasn't saved. Try again.");
  });

  it.each([
    ['refused now', true, 1],
    ['refused before', false, 0],
  ])('when notifications are %s', async (_, canAskAgain, asked) => {
    mockPhone.permission = { granted: false, canAskAgain };
    mockPhone.answer = { granted: false, canAskAgain: false };
    await show();
    await press(REMINDER);
    expect(mockPhone.asked).toBe(asked);
    expect(toggle(REMINDER)).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('Notifications from flust are blocked.');
  });
});
