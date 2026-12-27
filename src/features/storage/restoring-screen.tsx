import { useTranslation } from 'react-i18next';

import { WaitingScreen } from '@/ui/waiting-screen';

// Shown while storage closes and opens again on the restored data.
export function RestoringScreen() {
  const { t } = useTranslation();
  return <WaitingScreen title={t('restore.restoring')} />;
}
