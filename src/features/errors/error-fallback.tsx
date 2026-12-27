import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { recordError } from '@/features/errors/report-error';
import { MessageScreen } from '@/ui/message-screen';
import { Button } from '@/ui/button';
import { IconFlower } from '@/ui/icon-flower';
import { NextIcon, RestartIcon } from '@/ui/icons';

type ErrorFallbackProps = {
  onRetry: () => void;
  // Left out where there is no home to go back to, or where home is the screen that failed.
  onHome?: () => void;
};

// Static text only: nothing from the tree that failed is shown, so no half-built state reaches
// the screen. No red and no animation.
export function ErrorFallback({ onRetry, onHome }: ErrorFallbackProps) {
  const { t } = useTranslation();
  return (
    <MessageScreen
      drawing={(size) => <IconFlower petals={4} icon={RestartIcon} size={size} />}
      title={t('errors.fallback.title')}
      paragraphs={[t('errors.fallback.body')]}
      actions={
        <>
          <Button icon={NextIcon} label={t('errors.fallback.retry')} onPress={onRetry} />
          {onHome !== undefined && (
            <Button variant="plain" label={t('errors.fallback.home')} onPress={onHome} />
          )}
        </>
      }
    />
  );
}

// Expo Router's boundary only renders the fallback, so the fallback records what it caught.
export function useRecordRenderError(error: Error, route: string | null): void {
  useEffect(() => {
    void recordError(error, { kind: 'render', route });
  }, [error, route]);
}
