import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import type { FailureScreen } from '@/features/storage/storage-failure';
import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';
import { ButtonPlace } from '@/ui/button-place';
import { DeliberateButton } from '@/ui/deliberate-button';
import { HintCard } from '@/ui/hint-card';
import { IconFlower } from '@/ui/icon-flower';
import { CalendarIcon, NextIcon, PassphraseIcon, TrashIcon, WarningIcon } from '@/ui/icons';
import { useTheme } from '@/ui/theme-context';

type ResetScreenProps = {
  reason: Extract<FailureScreen, { kind: 'reset' }>['reason'];
  onRetry: () => void;
  onReset: () => void;
  // Whether everything has just been erased: what cannot be opened is new, and holds no data.
  erased?: boolean;
};

// Erasing cannot be undone, so it takes two explicit steps: the explanation, then a confirmation.
// No series of taps at one place ever erases, whatever its rhythm: the confirmation keeps the place
// of "Erase and start over" empty, as high as that button at any text size, and nothing else on the
// first step leads to it. That button can come where "Try again" was on the screen before, so
// neither step answers to quick taps. Each step has its key, so that it starts as a new screen.
export function ResetScreen({ reason, onRetry, onReset, erased = false }: ResetScreenProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [confirming, setConfirming] = useState(false);

  const icon = reason === 'journey-corrupted' ? CalendarIcon : PassphraseIcon;

  if (confirming) {
    const { erase } = filterOffer();
    // What is lost is said again: with large text, the card of the first step can be out of view.
    const body = t(erased ? 'storage.reset.confirm.body' : `storage.reset.confirm.loss.${reason}`);
    return (
      <MessageScreen
        key="confirm"
        drawing={(size) => (
          <IconFlower petals={4} icon={TrashIcon} size={size} color={colors.danger} />
        )}
        title={t('storage.reset.confirm.title')}
        paragraphs={[body, t(erase.what)]}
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
            <ButtonPlace variant="destructive" label={t('storage.reset.startOver')} />
          </>
        }
      />
    );
  }

  return (
    <MessageScreen
      key="explain"
      drawing={(size) => <IconFlower petals={4} icon={icon} size={size} />}
      title={t(erased ? 'storage.retry.erasedTitle' : `storage.reset.title.${reason}`)}
      paragraphs={[t(erased ? 'storage.reset.newUnopened' : `storage.reset.reasons.${reason}`)]}
      actions={
        <>
          <Button icon={NextIcon} label={t('storage.reset.retry')} onPress={onRetry} />
          <DeliberateButton
            label={t('storage.reset.startOver')}
            variant="destructive"
            onPress={() => setConfirming(true)}
          />
        </>
      }
    >
      {!erased && (
        <HintCard tone="caution" icon={WarningIcon} title={t('storage.reset.final')}>
          {t(`storage.reset.loss.${reason}`)}
        </HintCard>
      )}
    </MessageScreen>
  );
}
