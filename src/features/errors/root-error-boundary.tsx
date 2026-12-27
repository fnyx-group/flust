import type { ErrorBoundaryProps } from 'expo-router';
import { I18nextProvider, useTranslation } from 'react-i18next';

import { SystemBars } from '@/features/appearance/system-bars';
import { useThemeName } from '@/features/appearance/theme-choice';
import { useRecordRenderError } from '@/features/errors/error-fallback';
import { MessageScreen } from '@/ui/message-screen';
import { i18n } from '@/lib/i18n';
import { Button } from '@/ui/button';
import { IconFlower } from '@/ui/icon-flower';
import { NextIcon, RestartIcon } from '@/ui/icons';
import { ThemeProvider } from '@/ui/theme-context';

// Catches what the screen boundaries cannot: the gates of the root layout. It sits above the
// providers, so it brings its own translations and theme, and reads no storage or session. Trying
// again mounts the layout again, which counts as a new launch, so a failure that repeats during
// startup leads to safe mode. See docs/decisions/0028-error-boundaries-and-safe-mode.md.
export function RootErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useRecordRenderError(error, null);
  const theme = useThemeName();
  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider name={theme}>
        <SystemBars dark={theme === 'dark'} />
        <RootFallback onRetry={() => void retry()} />
      </ThemeProvider>
    </I18nextProvider>
  );
}

function RootFallback({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <MessageScreen
      drawing={(size) => <IconFlower petals={4} icon={RestartIcon} size={size} />}
      title={t('errors.root.title')}
      paragraphs={[t('errors.root.body')]}
      actions={<Button icon={NextIcon} label={t('errors.root.retry')} onPress={onRetry} />}
    />
  );
}
