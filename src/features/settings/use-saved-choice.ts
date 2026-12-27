import { useRef, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

import type { Result } from '@/domain/result';
import { saveChoice } from '@/features/settings/saved-choice';
import { i18n } from '@/lib/i18n';

type SavedChoice<Choice> = {
  save: (choice: Choice) => Promise<Result<void, unknown>>;
  apply: (choice: Choice) => Promise<void> | void;
  // Shown and spoken when the choice could not be stored.
  failure: 'settings.languageSaveFailed' | 'settings.themeSaveFailed';
};

export function useSavedChoice<Choice>({ save, apply, failure }: SavedChoice<Choice>) {
  const [saveFailed, setSaveFailed] = useState(false);
  // Bumped on each choice, so a save started before a newer choice never lands.
  const latest = useRef(0);

  async function choose(next: Choice): Promise<void> {
    const current = ++latest.current;
    setSaveFailed(false);
    const outcome = await saveChoice(
      { save, apply, isLatest: () => current === latest.current },
      next,
    );
    if (outcome !== 'save-failed') return;
    setSaveFailed(true);
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(i18n.t(failure));
  }

  return { choose, failure: saveFailed ? failure : null };
}
