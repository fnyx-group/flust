import type { TFunction } from 'i18next';

import { RHYTHM_IDS, type BreathingPhase, type RhythmId } from '@/domain/breathing';
import type { MinutesAndSeconds } from '@/domain/urge';
import type { RadioOption } from '@/ui/radio-group';

// Whole minutes left, rounded up, so the chip never reads "0 min" while time remains and starts
// at the full 20.
function minutesLeft({ minutes, seconds }: MinutesAndSeconds): number {
  return seconds > 0 ? minutes + 1 : minutes;
}

// "19 min left".
export function countdownText(t: TFunction, parts: MinutesAndSeconds): string {
  return t('emergency.countdown', { count: minutesLeft(parts) });
}

// "19 minutes left", the same minutes as the chip, in words.
export function spokenCountdown(t: TFunction, parts: MinutesAndSeconds): string {
  return t('emergency.countdownSpoken', {
    time: t('units.minute', { count: minutesLeft(parts) }),
  });
}

export function breathingLabel(t: TFunction, phase: BreathingPhase): string {
  return t(`emergency.breathing.${phase}`);
}

export function rhythmName(t: TFunction, rhythm: RhythmId): string {
  return t(`emergency.rhythm.names.${rhythm}`);
}

// "Breathe in 5 s, breathe out 5 s", for screen readers.
export function spokenRhythm(t: TFunction, rhythm: RhythmId): string {
  return t(`emergency.rhythm.spoken.${rhythm}`);
}

export function rhythmOptions(t: TFunction): RadioOption<RhythmId>[] {
  return RHYTHM_IDS.map((key) => ({
    key,
    label: rhythmName(t, key),
    detail: t(`emergency.rhythm.details.${key}`),
  }));
}
