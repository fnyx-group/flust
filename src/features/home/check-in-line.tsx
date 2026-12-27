import { useTranslation } from 'react-i18next';

import { todaysCheckIn } from '@/domain/check-in';
import { localDayNumber } from '@/domain/local-time';
import { useClock } from '@/features/clock/clock-context';
import { useRouter } from '@/features/navigation/use-router';
import { useSession } from '@/features/session/session-context';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { CheckInIcon } from '@/ui/icons';
import { NavRow } from '@/ui/nav-row';

// Opens the check-in. It follows the local day, so it waits again after midnight. It looks the same
// before and after: a missed check-in is never shown as a failure.
export function CheckInLine() {
  const router = useRouter();
  const { t } = useTranslation();
  const { checkIns } = useSession();
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  const done = todaysCheckIn(checkIns, today) !== null;
  return (
    <NavRow
      icon={CheckInIcon}
      label={done ? t('home.checkIn.done') : t('home.checkIn.todo')}
      accessibilityHint={t('home.checkIn.hint')}
      onPress={() => router.push('/check-in')}
    />
  );
}
