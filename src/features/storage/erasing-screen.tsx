import { useTranslation } from 'react-i18next';

import { WaitingScreen } from '@/ui/waiting-screen';

// Shown while storage closes and the files go.
export function ErasingScreen() {
  const { t } = useTranslation();
  return <WaitingScreen title={t('erase.erasing')} />;
}
