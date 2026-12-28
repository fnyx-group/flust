import { Stack } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { I18nextProvider } from 'react-i18next';

import { openStorage, type Storage } from '@/data/open-storage';
import { parseCheckInNote, type CheckIn } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { EMPTY_DRAFT } from '@/domain/onboarding';
import { CheckInScreen } from '@/features/check-in/check-in-screen';
import { SessionContext, type Session } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { StorageContext } from '@/features/storage/storage-context';
import { createI18n } from '@/lib/i18n';
import { unwrap } from '@test/arbitraries';
import { fakePlaces, writeIn } from '@test/fakes/fake-places';
import { createFakeStorage } from '@test/fakes/fake-storage';
import { systemBack, withSystemBack } from '@test/system-back';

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

describe('a note that was written', () => {
  const NOW = Date.UTC(2026, 11, 18, 21, 14);
  const NOTE = 'A long text about a hard day';
  const setCheckIn = jest.fn();
  let storage: Storage;

  const pass = () => act(async () => jest.advanceTimersByTimeAsync(500));
  const press = async (name: string, role = 'button') => {
    await fireEvent.press(screen.getByRole(role, { name }));
    await pass();
  };
  const field = () => screen.getByLabelText(/note/i);
  const write = async (text: string) => {
    await fireEvent.changeText(field(), text);
    await pass();
  };
  const asks = () => screen.queryByText('Leave without saving?') !== null;

  async function open(note: string | null = null) {
    const saved: CheckIn = {
      day: localDayNumber(NOW, deviceOffsetAt),
      recordedAt: NOW,
      updatedAt: NOW,
      mood: 3,
      urge: 'none',
      context: [],
      note: unwrap(parseCheckInNote(note ?? '')),
    };
    const checkIns = note === null ? [] : [saved];
    await renderRouter(
      {
        _layout: {
          unstable_settings: { anchor: 'index' },
          default: () => (
            <I18nextProvider i18n={english}>
              <StorageContext value={storage}>
                <SessionContext value={{ ...session, checkIns, setCheckIn }}>
                  <Stack screenOptions={{ headerShown: false }} />
                </SessionContext>
              </StorageContext>
            </I18nextProvider>
          ),
        },
        index: () => null,
        'check-in': withSystemBack(CheckInScreen),
      },
      { initialUrl: '/check-in' },
    );
    await pass();
  }

  beforeEach(async () => {
    jest.setSystemTime(NOW);
    setCheckIn.mockClear();
    storage = unwrap(await openStorage(createFakeStorage().deps));
  });

  it('is not lost without asking', async () => {
    await open();
    await write(NOTE);
    await press('Back');
    expect(asks()).toBe(true);
    expect(screen.getByText('What you wrote will be lost.')).toBeOnTheScreen();
    await press('Keep writing');
    expect(asks()).toBe(false);
    expect(field()).toHaveProp('value', NOTE);
    // The back of the system, by its button or its gesture.
    await systemBack();
    await pass();
    await press("Don't save");
    expect(screen).toHavePathname('/');
    expect(setCheckIn).not.toHaveBeenCalled();
  });

  it('is saved without a question', async () => {
    await open();
    await press('4 out of 5', 'radio');
    await press('Light', 'radio');
    await write(NOTE);
    await press('Save');
    expect(asks()).toBe(false);
    expect(screen).toHavePathname('/');
    expect(setCheckIn).toHaveBeenCalledWith(expect.objectContaining({ note: NOTE }));
  });

  // Whether something was written or not.
  it.each([null, NOTE])('cannot be left while the save runs (%s)', async (text) => {
    let saved: () => void = () => undefined;
    const { save } = storage.checkIns;
    jest.spyOn(storage.checkIns, 'save').mockImplementation(async (...checkIn) => {
      await new Promise<void>((resolve) => (saved = resolve));
      return save(...checkIn);
    });
    await open();
    await press('4 out of 5', 'radio');
    await press('Light', 'radio');
    if (text !== null) await write(text);
    await press('Save');
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();
    await systemBack();
    await pass();
    expect(screen).toHavePathname('/check-in');
    expect(asks()).toBe(false);
    saved();
    await pass();
    expect(screen).toHavePathname('/');
    expect(setCheckIn).toHaveBeenCalledTimes(1);
  });

  it('asks about the changes to a note saved the same day', async () => {
    await open('Fine');
    await write('Fine, then less so');
    await press('Back');
    expect(screen.getByText('Your latest changes will be lost.')).toBeOnTheScreen();
  });

  it.each([
    ['nothing was written', null, async (): Promise<void> => undefined],
    [
      'the note was erased again',
      null,
      async () => {
        await write(NOTE);
        await write('  ');
      },
    ],
    ['only choices were made', null, () => press('Light', 'radio')],
    ['the note is the one already saved', 'Fine', () => write('Fine ')],
  ] as const)('asks nothing when %s', async (_, note, answer) => {
    await open(note);
    await answer();
    await press('Back');
    expect(screen).toHavePathname('/');
  });
});
