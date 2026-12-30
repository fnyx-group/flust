import { act, renderHook } from '@testing-library/react-native';

import type { SettingsRepository } from '@/data/settings-repository';
import { err, ok } from '@/domain/result';
import { useRhythm } from '@/features/emergency/use-rhythm';

let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
beforeEach(() => void (mockFocused = true));

type Stored = Awaited<ReturnType<SettingsRepository['loadBreathingRhythm']>>;

// Settings that answer when the test says so.
async function setUp() {
  let answer: (stored: Stored) => void = () => undefined;
  const settings = {
    loadBreathingRhythm: () => new Promise<Stored>((resolve) => (answer = resolve)),
    saveBreathingRhythm: jest.fn<ReturnType<SettingsRepository['saveBreathingRhythm']>, [string]>(
      async () => ok(undefined),
    ),
  };
  const { result, rerender } = await renderHook(() => useRhythm(settings));
  const comeBack = async () => {
    for (mockFocused of [false, true]) await rerender(undefined);
  };
  return {
    result,
    settings,
    comeBack,
    answer: (stored: Stored) => act(async () => answer(stored)),
  };
}

it('breathes with the default rhythm while the chosen one is read', async () => {
  const { result, answer } = await setUp();
  expect(result.current.rhythm).toEqual({ id: 'long-exhale', known: false });
  await answer(ok('square'));
  expect(result.current.rhythm).toEqual({ id: 'square', known: true });
});

it.each([
  ['nothing is stored', ok(null)],
  ['the value is unknown', ok('4-7-8')],
  ['it cannot be read', err('storage-failed' as const)],
])('keeps the default rhythm when %s', async (_, stored) => {
  const { result, answer } = await setUp();
  await answer(stored);
  expect(result.current.rhythm).toEqual({ id: 'long-exhale', known: true });
});

it('keeps a choice made before the stored one is read', async () => {
  const { result, settings, answer } = await setUp();
  await act(async () => result.current.choose('even'));
  await answer(ok('square'));
  expect(result.current.rhythm).toEqual({ id: 'even', known: true });
  expect(settings.saveBreathingRhythm).toHaveBeenCalledWith('even');
});

describe('once the screen comes back from under another one', () => {
  it('takes the rhythm chosen there, even over one chosen here', async () => {
    const { result, answer, comeBack } = await setUp();
    await answer(ok('square'));
    await act(async () => result.current.choose('even'));
    await comeBack();
    await answer(ok('long-exhale'));
    expect(result.current.rhythm).toEqual({ id: 'long-exhale', known: true });
  });

  it('is the same rhythm when nothing has changed, or when it cannot be read', async () => {
    const { result, answer, comeBack } = await setUp();
    await answer(ok('square'));
    const shown = result.current.rhythm;
    for (const stored of [ok('square'), err('storage-failed' as const)]) {
      await comeBack();
      await answer(stored);
      expect(result.current.rhythm).toBe(shown);
    }
  });

  it('keeps a choice that could not be stored', async () => {
    const { result, settings, answer, comeBack } = await setUp();
    await answer(ok('square'));
    settings.saveBreathingRhythm.mockResolvedValue(err('storage-failed'));
    await act(async () => result.current.choose('even'));
    await comeBack();
    await answer(ok('square'));
    expect(result.current.rhythm).toEqual({ id: 'even', known: true });
  });
});
