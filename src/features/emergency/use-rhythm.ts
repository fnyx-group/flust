import { useCallback, useRef, useState } from 'react';

import type { SettingsRepository } from '@/data/settings-repository';
import { DEFAULT_RHYTHM, toRhythmId, type RhythmId } from '@/domain/breathing';
import { useFocusEffect } from '@/features/navigation/use-focus-effect';

export type Rhythm = { readonly id: RhythmId; readonly known: boolean };

// The rhythm the person chose, kept with the settings. Breathing never waits for storage: it starts
// with the default one, which the chosen one replaces a moment later. A choice applies at once, and
// one that could not be stored is only lost for the next visit: nothing is said of it here. The screen
// holds it, so that it lasts as long as the visit.
//
// Two screens can breathe, and the urge screen opens over the other one from the icon. So the rhythm is
// read again each time the screen is in front.
export function useRhythm(
  settings: Pick<SettingsRepository, 'loadBreathingRhythm' | 'saveBreathingRhythm'>,
) {
  const [rhythm, setRhythm] = useState<Rhythm>({ id: DEFAULT_RHYTHM, known: false });
  // Whether the last choice made here is still to be stored.
  const unsaved = useRef(false);
  const choices = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const before = choices.current;
      void settings.loadBreathingRhythm().then((stored) => {
        // A choice made meanwhile, or that only this screen knows, is the one to keep.
        if (!active || choices.current !== before || unsaved.current) return;
        setRhythm((shown) => {
          if (!stored.ok && shown.known) return shown;
          const id = toRhythmId(stored.ok ? stored.value : null);
          return shown.known && shown.id === id ? shown : { id, known: true };
        });
      });
      return () => {
        active = false;
      };
    }, [settings]),
  );

  function choose(id: RhythmId) {
    choices.current += 1;
    const choice = choices.current;
    unsaved.current = true;
    setRhythm({ id, known: true });
    void settings.saveBreathingRhythm(id).then((saved) => {
      if (saved.ok && choices.current === choice) unsaved.current = false;
    });
  }

  return { rhythm, choose };
}
