import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterRequestPhase } from '@/domain/filter-request';
import { Button } from '@/ui/button';
import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type RequestFooterProps = {
  phase: FilterRequestPhase['phase'];
  // Something else is under way.
  working: boolean;
  // The request is being saved or applied.
  busy: boolean;
  // In the row of a switch, rather than at the bottom of the screen: what the request is about, for
  // screen readers, since the filter may have one too.
  about?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

// The two answers to a request that waits, to weaken the filter, to unblock apps or to let them be
// deleted. Cancelling keeps its place as the wait ends, so that a tap on it then still cancels: the
// other answer comes over it at the bottom of the screen, and under it in a row.
export function RequestFooter({
  phase,
  working,
  busy,
  about,
  onConfirm,
  onCancel,
}: RequestFooterProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  if (phase === 'expired') return null;
  const inRow = about !== undefined;
  const confirm = phase === 'confirm' && (
    <Button
      variant="secondary"
      label={t('filter.request.confirmOpen')}
      accessibilityHint={about}
      disabled={working}
      onPress={onConfirm}
    />
  );
  return (
    <View style={[styles.footer, inRow && styles.inRow]}>
      {!inRow && confirm}
      <Button
        label={t('filter.request.cancel')}
        accessibilityHint={about}
        // Confirmed, the request can no longer be taken back.
        disabled={busy}
        onPress={onCancel}
      />
      {inRow && confirm}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
  inRow: {
    paddingTop: 0,
  },
}));
