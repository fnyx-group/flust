import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import type { FailureScreen } from '@/features/storage/storage-failure';
import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';
import { DeliberateButton } from '@/ui/deliberate-button';

type ResetScreenProps = {
  reason: Extract<FailureScreen, { kind: 'reset' }>['reason'];
  onRetry: () => void;
  onReset: () => void;
  // Whether everything has just been erased: what cannot be opened is new, and holds no data.
  erased?: boolean;
};

// Erasing cannot be undone, so it takes two explicit steps: the explanation, then a confirmation.
// A retry can lead here, with the first step where its "Try again" was. So the confirmation puts
// "Cancel" there, and taps that go on at the same place never erase, whatever their rhythm. Neither
// step answers to quick taps. Each step has its key, so that it starts as a new screen.
export function ResetScreen({ reason, onRetry, onReset, erased = false }: ResetScreenProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);

  if (confirming) {
    const { erase } = filterOffer();
    const body = t('storage.reset.confirm.body');
    return (
      <MessageScreen
        key="confirm"
        title={t('storage.reset.confirm.title')}
        paragraphs={erase === null ? [body] : [body, t(erase.what)]}
        actions={
          <>
            <Button
              label={t('storage.reset.confirm.cancel')}
              onPress={() => setConfirming(false)}
            />
            <DeliberateButton
              label={t('storage.reset.confirm.erase')}
              variant="destructive"
              onPress={onReset}
            />
          </>
        }
      />
    );
  }

  return (
    <MessageScreen
      key="explain"
      title={t(erased ? 'storage.retry.erasedTitle' : 'storage.reset.title')}
      paragraphs={
        erased
          ? [t('storage.reset.newUnopened')]
          : [t(`storage.reset.reasons.${reason}`), t('storage.reset.noRecovery')]
      }
      actions={
        <>
          <DeliberateButton
            label={t('storage.reset.startOver')}
            onPress={() => setConfirming(true)}
          />
          <Button label={t('storage.reset.retry')} variant="secondary" onPress={onRetry} />
        </>
      }
    />
  );
}
