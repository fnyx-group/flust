import { usePreventRemove } from 'expo-router';
import { useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmSheet } from '@/ui/confirm-sheet';

type LeaveTyped = {
  // Whether a text was written that leaving would lose.
  typed: boolean;
  // Whether that text changes one that is already saved.
  edits?: boolean;
  busy: boolean;
  // Set in the same frame as the tap that saves, while busy still reads false.
  saving: RefObject<boolean>;
};

type Leaving = {
  // To call in the handler that ends a save, right before the screen closes.
  letGo: () => void;
  sheet: ReactNode;
};

// For a screen of questions with a text among them. Every way out, the back button, Android back or
// a gesture, asks before losing what was written, in the words of the note screen. Choices alone take
// a tap to make again, so nothing is asked for them. Nothing can leave while a save runs.
export function useLeaveTyped({ typed, edits = false, busy, saving }: LeaveTyped): Leaving {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const [leave, setLeave] = useState<(() => void) | null>(null);

  const allowRemove = usePreventRemove(busy || (typed && !done), ({ repeat }) => {
    if (!saving.current) setLeave(() => repeat);
  });

  return {
    letGo: () => {
      setDone(true);
      allowRemove();
    },
    sheet: (
      <ConfirmSheet
        visible={leave !== null}
        title={t('journal.note.leave.title')}
        message={t(edits ? 'journal.note.leave.message' : 'journal.note.leave.messageNew')}
        cancelLabel={t('journal.note.leave.keep')}
        confirmLabel={t('journal.note.leave.discard')}
        onCancel={() => setLeave(null)}
        onConfirm={() => {
          setLeave(null);
          setDone(true);
          leave?.();
        }}
      />
    ),
  };
}
