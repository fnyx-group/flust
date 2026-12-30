import * as fc from 'fast-check';

import { breathingStep, DEFAULT_RHYTHM, RHYTHM_IDS, RHYTHMS, toRhythmId } from '@/domain/breathing';
import { duration } from '@test/arbitraries';

describe('toRhythmId', () => {
  it.each(RHYTHM_IDS)('reads %s back as stored', (id) => {
    expect(toRhythmId(id)).toBe(id);
  });

  it.each([null, '', 'Even', '4-4-6'])('reads %p as the default rhythm', (stored) => {
    expect(toRhythmId(stored)).toBe(DEFAULT_RHYTHM);
  });
});

describe('the rhythms', () => {
  it('have the seconds that the list and the voice say', () => {
    const seconds = RHYTHM_IDS.map((id) => RHYTHMS[id].map((part) => part.seconds));
    expect(seconds).toEqual([
      [3, 1, 6],
      [5, 5],
      [4, 4, 4, 4],
    ]);
  });

  it.each(RHYTHM_IDS)('goes on from where the last phase ended, breath after breath: %s', (id) => {
    const parts = RHYTHMS[id];
    parts.forEach(({ from }, index) => expect(from).toBe(parts.at(index - 1)?.to));
    expect(parts[0]).toMatchObject({ phase: 'inhale', from: 0 });
  });
});

describe('breathingStep', () => {
  it.each([
    [0, 'inhale', 3, 0],
    [999, 'inhale', 3, 0],
    [1000, 'inhale', 2, 0],
    [2999, 'inhale', 1, 0],
    [3000, 'again', 1, 1],
    [3999, 'again', 1, 1],
    [4000, 'exhale', 6, 2],
    [9999, 'exhale', 1, 2],
    [10_000, 'inhale', 3, 3],
    [23_500, 'again', 1, 7],
  ] as const)(
    'long exhale at %i ms: %s, %i seconds left, step %i',
    (elapsed, phase, secondsLeft, index) => {
      expect(breathingStep('long-exhale', elapsed)).toMatchObject({ phase, secondsLeft, index });
    },
  );

  it('holds twice in the square rhythm, once full and once empty', () => {
    expect(breathingStep('square', 5000)).toMatchObject({ phase: 'hold', from: 1, to: 1 });
    expect(breathingStep('square', 13_000)).toMatchObject({ phase: 'hold', from: 0, to: 0 });
  });

  it('tells how far into the phase it is, so an animation can resume there', () => {
    expect(breathingStep('even', 2500)).toMatchObject({ progress: 0.5, msLeft: 2500 });
    expect(breathingStep('even', 9000)).toMatchObject({ progress: 0.8, msLeft: 1000 });
  });

  it.each(RHYTHM_IDS)('starts with the inhale when the clock is behind its start: %s', (id) => {
    const first = RHYTHMS[id][0];
    expect(breathingStep(id, -5000)).toMatchObject({
      phase: 'inhale',
      secondsLeft: first.seconds,
      index: 0,
    });
  });

  it('moves through the phases in order, one step at a time', async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...RHYTHM_IDS), duration, (id, elapsed) => {
        const step = breathingStep(id, elapsed);
        const next = breathingStep(id, elapsed + step.msLeft);
        const parts = RHYTHMS[id];
        return (
          next.index === step.index + 1 &&
          next.phase === parts[next.index % parts.length]?.phase &&
          next.from === step.to &&
          step.secondsLeft >= 1 &&
          step.progress >= 0 &&
          step.progress < 1
        );
      }),
    );
  });
});
