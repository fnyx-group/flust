import { useEffect, useState } from 'react';

import type { SettingsRepository } from '@/data/settings-repository';

// Whether the plans and the reasons are hidden, kept with the settings. Null until the stored choice is
// known, so that they never show for a moment to someone who hid them. When it cannot be read, they are
// hidden, and the button shows them. A choice applies at once, and one that could not be stored is only
// lost for the next visit: nothing is said of it. The screen holds it, so that it lasts as long as the
// visit.
export function usePlansHidden(
  settings: Pick<SettingsRepository, 'loadPlansHidden' | 'savePlansHidden'>,
) {
  const [hidden, setHidden] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void settings.loadPlansHidden().then((stored) => {
      if (active) setHidden(!stored.ok || stored.value);
    });
    return () => {
      active = false;
    };
  }, [settings]);

  function hide(next: boolean) {
    setHidden(next);
    void settings.savePlansHidden(next);
  }

  return { hidden, hide };
}
