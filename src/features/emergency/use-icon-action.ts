import { useEffect } from 'react';

import { iconAction } from '@/features/emergency/icon-action';
import { hold, isLocked, isRecentTap } from '@/features/lock/held-navigation';
import { URGE_ROUTE } from '@/features/navigation/outside-route';
import { useOpenOutside } from '@/features/navigation/use-open-outside';
import { useSession } from '@/features/session/session-context';
import { i18n } from '@/lib/i18n';

// A long press on flust's icon offers the urge screen, in the language of flust, once the onboarding
// is over: before that, and after an erase, there is no urge screen to open. An action dragged to the
// home screen of Android cannot be taken back. It then opens flust, and its tap is dropped, so that
// it opens nothing when the onboarding ends.
//
// While flust is locked, the tap waits for the unlock, as a notification tap does. One given up at the
// lock is dropped after a few minutes, so that it never records a visit nobody asked for. Only the
// current root takes it (useCurrentRoot), so one that is unmounting never loses it.
export function useIconAction(isCurrentRoot: () => boolean): void {
  const { journey } = useSession();
  const started = journey !== null;
  const open = useOpenOutside();

  useEffect(() => {
    if (!started) {
      void iconAction.hide();
      return;
    }
    const show = () => void iconAction.show(i18n.t('emergency.iconAction'));
    show();
    i18n.on('languageChanged', show);
    return () => i18n.off('languageChanged', show);
  }, [started]);

  useEffect(() => {
    async function follow() {
      if (!isCurrentRoot()) return;
      const tappedAt = await iconAction.takeTap();
      if (tappedAt === null || !started || !isRecentTap(tappedAt)) return;
      if (isLocked()) hold(URGE_ROUTE, tappedAt);
      else open(URGE_ROUTE);
    }
    void follow();
    return iconAction.onTap(() => void follow());
  }, [isCurrentRoot, started, open]);
}
