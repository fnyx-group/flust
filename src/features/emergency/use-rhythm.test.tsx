import { act, renderHook } from '@testing-library/react-native';

import type { SettingsRepository } from '@/data/settings-repository';
import { err, ok } from '@/domain/result';
import { useRhythm } from '@/features/emergency/use-rhythm';

type Stored = Awaited<ReturnType<SettingsRepository['loadBreathingRhythm']>>;

// Settings that answer when the test says so.
async function setUp() {
  let answer: (stored: Stored) => void = () => undefined;
  const settings = {
    loadBreathingRhythm: () => new Promise<Stored>((resolve) => (answer = resolve)),
    saveBreathingRhythm: jest.fn(async () => ok(undefined)),
  };
  const { result } = await renderHook(() => useRhythm(settings));
  return { result, settings, answer: (stored: Stored) => act(async () => answer(stored)) };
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
