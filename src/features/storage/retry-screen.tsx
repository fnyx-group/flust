import { useTranslation } from 'react-i18next';

import type { FailureScreen } from '@/features/storage/storage-failure';
import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';

type RetryScreenProps = {
  reason: Extract<FailureScreen, { kind: 'retry' }>['reason'];
  onRetry: () => void;
  // Given at launch only, where nothing else is within reach.
  onSafeMode?: () => void;
};

export function RetryScreen({ reason, onRetry, onSafeMode }: RetryScreenProps) {
  const { t } = useTranslation();
  return (
    <MessageScreen
      title={t('storage.retry.title')}
      paragraphs={[t(`storage.retry.reasons.${reason}`)]}
      actions={
        <>
          <Button label={t('storage.retry.action')} onPress={onRetry} />
          {onSafeMode !== undefined && (
            <Button variant="plain" label={t('errors.safeMode.open')} onPress={onSafeMode} />
          )}
        </>
      }
    />
  );
}
