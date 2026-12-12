import { useTranslation } from 'react-i18next';

import { MessageScreen } from '@/ui/message-screen';

// Shown while storage closes and opens again on the restored data, so the screen is never blank.
export function RestoringScreen() {
  const { t } = useTranslation();
  return <MessageScreen title={t('restore.restoring')} paragraphs={[]} actions={null} />;
}
