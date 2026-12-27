import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { PaleGround } from '@/ui/theme-context';

type FilterDisclosureSheetProps = {
  visible: boolean;
  onAccept: () => void;
  onDecline: () => void;
  // Once the sheet is gone, on iOS.
  onDismissed: () => void;
};

// What turning the filter on does, shown before the system's own dialog: Google Play's prominent
// disclosure on Android, the notice about private browsing in Safari on iOS. Declining is the safe
// choice, so it comes first, as in every sheet.
export function FilterDisclosureSheet({
  visible,
  onAccept,
  onDecline,
  onDismissed,
}: FilterDisclosureSheetProps) {
  const { t } = useTranslation();
  const { text, accept } = filterOffer().disclosure;
  return (
    <PaleGround>
      <ConfirmSheet
        visible={visible}
        title={t('filter.disclosure.title')}
        message={text.map((key) => t(key)).join('\n\n')}
        confirmLabel={t(accept)}
        cancelLabel={t('filter.disclosure.later')}
        onConfirm={onAccept}
        onCancel={onDecline}
        onDismissed={onDismissed}
      />
    </PaleGround>
  );
}
