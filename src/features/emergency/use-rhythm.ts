import { useEffect, useRef, useState } from 'react';

import type { SettingsRepository } from '@/data/settings-repository';
import { DEFAULT_RHYTHM, toRhythmId, type RhythmId } from '@/domain/breathing';

export type Rhythm = { readonly id: RhythmId; readonly known: boolean };

// The rhythm the person chose, kept with the settings. Breathing never waits for storage: it starts
// with the default one, which the chosen one replaces a moment later. A choice applies at once, and
// one that could not be stored is only lost for the next visit: nothing is said of it here. The screen
// holds it, so that it lasts as long as the visit.
export function useRhythm(
  settings: Pick<SettingsRepository, 'loadBreathingRhythm' | 'saveBreathingRhythm'>,
) {
  const [rhythm, setRhythm] = useState<Rhythm>({ id: DEFAULT_RHYTHM, known: false });
  const chosen = useRef(false);

  useEffect(() => {
    let active = true;
    void settings.loadBreathingRhythm().then((stored) => {
      if (!active || chosen.current) return;
      setRhythm({ id: toRhythmId(stored.ok ? stored.value : null), known: true });
    });
    return () => {
      active = false;
    };
  }, [settings]);

  function choose(id: RhythmId) {
    chosen.current = true;
    setRhythm({ id, known: true });
    void settings.saveBreathingRhythm(id);
  }

  return { rhythm, choose };
}
