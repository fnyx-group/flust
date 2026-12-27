import { Stack } from 'expo-router';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { I18nextProvider } from 'react-i18next';

import { EMPTY_DRAFT } from '@/domain/onboarding';
import type { Storage } from '@/data/open-storage';
import { CheckInScreen } from '@/features/check-in/check-in-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { fakePlaces, writeIn } from '@test/fakes/fake-places';

jest.mock('@/data/native', () => ({}));
jest.mock('@/features/shared/flust-privacy', () => ({ flustPrivacy: { elapsedMs: () => 0 } }));
jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
  getCalendars: () => [{ firstWeekday: 2, uses24hourClock: true }],
}));

const english = createI18n('en');
const session = { journey: null, draft: EMPTY_DRAFT, checkIns: [] } as unknown as Session;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('keeps the note being written above the keyboard', async () => {
  const { scrollTo, shown } = fakePlaces({ y: 620, height: 55 });
  await renderRouter(
    {
      _layout: () => (
        <I18nextProvider i18n={english}>
          <StorageContext value={{} as Storage}>
            <SessionContext value={session}>
              <Stack screenOptions={{ headerShown: false }} />
            </SessionContext>
          </StorageContext>
        </I18nextProvider>
      ),
      index: CheckInScreen,
    },
    { initialUrl: '/' },
  );
  await writeIn(screen.getByLabelText(/note/i), 0);
  await act(async () => jest.advanceTimersByTimeAsync(500));
  expect(scrollTo).toHaveBeenLastCalledWith(shown);
});
