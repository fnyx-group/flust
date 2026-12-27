import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorReportView } from '@/features/errors/error-report-view';
import { canOpenReport } from '@/features/errors/report-access';
import { authenticate, deviceSecurity } from '@/features/lock/local-auth';
import { EraseView } from '@/features/settings/erase-view';
import { createAppEraseFlow } from '@/features/storage/app-erase-flow';
import type { Erased, EraseStep } from '@/features/storage/erase-flow';
import { ErasingScreen } from '@/features/storage/erasing-screen';
import { DeliberateButton } from '@/ui/deliberate-button';
import { ErrorReportIcon, RestartIcon, TrashIcon } from '@/ui/icons';
import { MessageScreen } from '@/ui/message-screen';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { useDeliberate } from '@/ui/use-deliberate';
import { useLargeText } from '@/ui/use-large-text';
import { StillWave } from '@/ui/wave-drawing';

type SafeModeView = 'choices' | 'report' | 'erase' | 'erasing';

const REASONS = {
  launch: ['errors.safeMode.stopped'],
  unfinished: ['errors.safeMode.eraseUnfinished'],
  unchecked: ['errors.safeMode.eraseUnchecked'],
  unopened: ['errors.safeMode.storageUnopened', 'errors.safeMode.dataMayRemain'],
  'unopened-as-new': ['errors.safeMode.storageUnopened'],
} as const;

type SafeModeScreenProps = {
  // Why it opened: launches that never reached a screen, an erase that did not finish, one that
  // could not be looked for, or storage that still does not open after a retry, with data that may
  // still be there or after everything was erased.
  reason: keyof typeof REASONS;
  onRetry: () => void;
  // Told before any other choice opens, so that a slow "Try again" does not close it.
  onNavigate?: () => void;
  onErased: (end: Erased) => void;
  // "Try again" opens the app only if no erase is unfinished, so a failed one leaves this screen.
  onEraseFailed: () => void;
};

// Opens neither storage nor the session, and shows no data, so it sits outside the lock: the lock
// settings live in the database that may be what fails. The error report asks for the phone's
// own check first; erasing does not, since uninstalling erases the same data. "Try again" is where
// "Open safe mode" was on the screen before, so it does not answer to a double tap, which would close
// this screen unread. Neither does "Erase everything". See
// docs/decisions/0028-error-boundaries-and-safe-mode.md.
export function SafeModeScreen({
  reason,
  onRetry,
  onNavigate,
  onErased,
  onEraseFailed,
}: SafeModeScreenProps) {
  const { t } = useTranslation();
  const largeText = useLargeText();
  const [view, setView] = useState<SafeModeView>('choices');
  const [checking, setChecking] = useState(false);
  const [reportRefused, setReportRefused] = useState(false);
  const [eraseFlow] = useState(() =>
    createAppEraseFlow((step: EraseStep) => {
      if (step === 'erase-failed') onEraseFailed();
      else if (step === 'erasing') setView(step);
      else onErased(step);
    }),
  );

  function navigate(next: SafeModeView) {
    onNavigate?.();
    setView(next);
  }

  async function openReport() {
    // Before the phone's own check, which the app must not open under.
    onNavigate?.();
    setChecking(true);
    setReportRefused(false);
    const allowed = await canOpenReport({
      security: deviceSecurity,
      authenticate: () =>
        authenticate({
          prompt: t('errors.safeMode.reportPrompt'),
          cancel: t('errors.safeMode.reportCancel'),
        }),
    });
    setChecking(false);
    if (allowed) setView('report');
    else setReportRefused(true);
  }

  switch (view) {
    case 'report':
      return <ErrorReportView onBack={() => navigate('choices')} />;
    case 'erase':
      return (
        <EraseView
          onBack={() => navigate('choices')}
          onErase={() => void eraseFlow.eraseWithoutStorage()}
        />
      );
    case 'erasing':
      return <ErasingScreen />;
    case 'choices':
      return (
        <MessageScreen
          marked
          title={t('errors.safeMode.title')}
          paragraphs={REASONS[reason].map((key) => t(key))}
          notice={reportRefused ? t('errors.safeMode.reportRefused') : null}
          actions={
            <DeliberateButton
              icon={RestartIcon}
              label={t('errors.safeMode.retry')}
              onPress={onRetry}
            />
          }
        >
          {!largeText && <StillWave height={WAVE.height} lines={WAVE.lines} />}
          <RowGroup>
            <NavRow
              label={t('errors.safeMode.report')}
              icon={ErrorReportIcon}
              subtitle={t('errors.safeMode.reportHint')}
              disabled={checking}
              onPress={() => void openReport()}
            />
            <EraseRow label={t('errors.safeMode.erase')} onPress={() => navigate('erase')} />
          </RowGroup>
        </MessageScreen>
      );
  }
}

const WAVE = { height: 120, lines: 32 } as const;

// It can come under a tap meant for the screen before.
function EraseRow({ label, onPress }: { label: string; onPress: () => void }) {
  return <NavRow label={label} icon={TrashIcon} destructive onPress={useDeliberate(onPress)} />;
}
