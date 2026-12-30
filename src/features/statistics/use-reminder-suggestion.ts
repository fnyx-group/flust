import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import { useTranslation } from 'react-i18next';

import { localDayNumber } from '@/domain/local-time';
import {
  suggestReminder,
  withAnswer,
  type ReminderSuggestion,
  type SuggestionAnswers,
} from '@/domain/reminder-suggestion';
import { allRemindersOff } from '@/domain/reminders';
import type { StatisticsFacts } from '@/domain/statistics';
import { useLock } from '@/features/lock/lock-context';
import { askForNotifications } from '@/features/reminders/ask-for-notifications';
import { notifier } from '@/features/reminders/notifier';
import { requestReminderSync } from '@/features/reminders/sync-requests';
import { useSession } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { useStorage } from '@/features/storage/storage-context';
import { ignoreLateTaps } from '@/ui/late-taps';

type Offer = { readonly suggestion: ReminderSuggestion; readonly answers: SuggestionAnswers };

export type SuggestionNotice = 'denied' | 'save-failed';

export type SuggestionState = {
  readonly offer: Offer | null;
  readonly accepted: boolean;
  readonly notice: SuggestionNotice | null;
};

const NOTHING: SuggestionState = { offer: null, accepted: false, notice: null };

// Looked for each time the statistics are read, so on each return to their screen. Without all of what
// it depends on, nothing is suggested: it can wait.
export function useReminderSuggestion(facts: StatisticsFacts): {
  state: SuggestionState;
  accept: () => void;
  refuse: () => void;
} {
  const { t } = useTranslation();
  const storage = useStorage();
  const lock = useLock();
  const { latestLapse } = useSession();
  const [state, setState] = useState<SuggestionState>(NOTHING);
  const answering = useRef(false);
  const { offer, notice } = state;

  useEffect(() => {
    let active = true;
    void Promise.all([
      storage.reminders.load(),
      storage.reminders.loadAnswers(),
      storage.profile.load(),
    ]).then(([settings, answers, profile]) => {
      if (!active || !settings.ok || !answers.ok || !profile.ok) return;
      const suggestion = suggestReminder(
        {
          facts,
          settings: settings.value,
          riskMoments: profile.value.riskMoments,
          answers: answers.value,
          latestLapse,
        },
        Date.now(),
        deviceOffsetAt,
      );
      setState(
        suggestion === null
          ? NOTHING
          : { ...NOTHING, offer: { suggestion, answers: answers.value } },
      );
    });
    return () => {
      active = false;
    };
  }, [facts, latestLapse, storage]);

  // Coming back from the system settings, notifications may be allowed.
  useEffect(() => {
    if (notice !== 'denied') return undefined;
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      void notifier.getPermission().then(({ granted }) => {
        if (granted) setState((shown) => ({ ...shown, notice: null }));
      });
    });
    return () => subscription.remove();
  }, [notice]);

  function say(next: SuggestionNotice) {
    setState((shown) => ({ ...shown, notice: next }));
    AccessibilityInfo.announceForAccessibility(
      t(next === 'denied' ? 'reminders.denied' : 'reminders.saveFailed'),
    );
  }

  // Asks for notifications as the reminders screen does. A refusal answers nothing: the card stays,
  // with the way to the system settings, and can still be refused itself.
  async function addReminder({ suggestion, answers }: Offer) {
    const before = await notifier.getPermission();
    const permission =
      before.granted || !before.canAskAgain ? before : await askForNotifications(storage, lock);
    if (permission === null) return say('save-failed');
    if (!permission.granted) return say('denied');
    const settings = await storage.reminders.load();
    if (!settings.ok) return say('save-failed');
    // Without the permission, every reminder was off: this one brings back no other.
    const others = before.granted ? settings.value : allRemindersOff(settings.value);
    const saved = await storage.reminders.saveAnswers(
      withAnswer(answers, suggestion, localDayNumber(Date.now(), deviceOffsetAt)),
      { ...others, harderHours: { ...suggestion.reminder, on: true } },
    );
    if (!saved.ok) return say('save-failed');
    ignoreLateTaps();
    setState({ ...NOTHING, accepted: true });
    // On both platforms: a live region on a line that has just appeared is not read reliably.
    AccessibilityInfo.announceForAccessibility(t('statistics.suggestion.accepted'));
    requestReminderSync();
  }

  // A no that is not stored would bring the card back: it stays, and says so.
  async function forget({ suggestion, answers }: Offer) {
    const today = localDayNumber(Date.now(), deviceOffsetAt);
    const saved = await storage.reminders.saveAnswers(withAnswer(answers, suggestion, today), null);
    if (!saved.ok) return say('save-failed');
    ignoreLateTaps();
    setState(NOTHING);
  }

  // One answer at a time.
  function answer(task: () => Promise<void>) {
    if (answering.current) return;
    answering.current = true;
    void task()
      .catch(() => say('save-failed'))
      .finally(() => {
        answering.current = false;
      });
  }

  return {
    state,
    accept() {
      if (offer === null) return;
      answer(() => addReminder(offer));
    },
    refuse() {
      if (offer === null) return;
      answer(() => forget(offer));
    },
  };
}
