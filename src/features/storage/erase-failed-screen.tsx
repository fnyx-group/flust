import { useTranslation } from 'react-i18next';

import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';

// Part of the data may already be gone, so trying again erases again: opening what is left would
// bring back a half-erased journey.
type EraseFailedScreenProps = {
  onRetry: () => void;
  // Given at launch only, where nothing else is within reach.
  onSafeMode?: () => void;
};

export function EraseFailedScreen({ onRetry, onSafeMode }: EraseFailedScreenProps) {
  const { t } = useTranslation();
  return (
    <MessageScreen
      title={t('erase.failed.title')}
      paragraphs={[t('erase.failed.body')]}
      actions={
        <>
          <Button label={t('erase.failed.retry')} onPress={onRetry} />
          {onSafeMode !== undefined && (
            <Button variant="plain" label={t('errors.safeMode.open')} onPress={onSafeMode} />
          )}
        </>
      }
    />
  );
}
