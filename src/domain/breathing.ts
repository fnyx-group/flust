import { isOneOf } from '@/domain/guards';
import { MS_PER_SECOND } from '@/domain/time';

// In the order of the list, the default first. The ids are stored, so a released one is never
// renamed.
export const RHYTHM_IDS = ['long-exhale', 'even', 'square'] as const;

export type RhythmId = (typeof RHYTHM_IDS)[number];

export const DEFAULT_RHYTHM: RhythmId = 'long-exhale';

const isRhythmId = isOneOf(RHYTHM_IDS);

// A stored value that is missing or unknown, such as one written by a later flust, means the default.
export function toRhythmId(stored: string | null): RhythmId {
  return isRhythmId(stored) ? stored : DEFAULT_RHYTHM;
}

// `again` is a second, short breath in on top of the first.
export type BreathingPhase = 'inhale' | 'again' | 'hold' | 'exhale';

type RhythmPart = {
  readonly phase: BreathingPhase;
  readonly seconds: number;
  // How full the lungs are at its start and at its end, from 0 to 1. The flower opens as much.
  readonly from: number;
  readonly to: number;
};

// The seconds are a choice of flust, for a slow breath that is easy to follow. No effect is claimed
// for them (docs/decisions/0074-more-ways-through-an-urge.md).
export const RHYTHMS: Record<RhythmId, readonly [RhythmPart, ...RhythmPart[]]> = {
  'long-exhale': [
    { phase: 'inhale', seconds: 3, from: 0, to: 0.8 },
    { phase: 'again', seconds: 1, from: 0.8, to: 1 },
    { phase: 'exhale', seconds: 6, from: 1, to: 0 },
  ],
  even: [
    { phase: 'inhale', seconds: 5, from: 0, to: 1 },
    { phase: 'exhale', seconds: 5, from: 1, to: 0 },
  ],
  square: [
    { phase: 'inhale', seconds: 4, from: 0, to: 1 },
    { phase: 'hold', seconds: 4, from: 1, to: 1 },
    { phase: 'exhale', seconds: 4, from: 1, to: 0 },
    { phase: 'hold', seconds: 4, from: 0, to: 0 },
  ],
};

export type BreathingStep = Pick<RhythmPart, 'phase' | 'from' | 'to'> & {
  // Counts down within the phase, to 1.
  readonly secondsLeft: number;
  // Grows by one with every phase across breaths, so a new phase is easy to detect.
  readonly index: number;
  // How far into the phase, from 0 to 1, so an animation can resume where it should be.
  readonly progress: number;
  readonly msLeft: number;
};

// Breathing runs on the time elapsed since its first breath, so it resumes in the right phase after
// the app comes back from the background. A negative time counts as the start.
export function breathingStep(rhythm: RhythmId, elapsed: number): BreathingStep {
  const parts = RHYTHMS[rhythm];
  const breathMs = parts.reduce((sum, { seconds }) => sum + seconds, 0) * MS_PER_SECOND;
  const ms = Math.max(0, elapsed);
  const breath = Math.floor(ms / breathMs);
  let into = ms - breath * breathMs;
  let position = 0;
  let part: RhythmPart = parts[0];
  for (const next of parts.slice(1)) {
    const length = part.seconds * MS_PER_SECOND;
    if (into < length) break;
    into -= length;
    position += 1;
    part = next;
  }
  const { phase, seconds, from, to } = part;
  const length = seconds * MS_PER_SECOND;
  const msLeft = length - into;
  return {
    phase,
    from,
    to,
    secondsLeft: Math.ceil(msLeft / MS_PER_SECOND),
    index: breath * parts.length + position,
    progress: into / length,
    msLeft,
  };
}
