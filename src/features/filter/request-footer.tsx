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
  onConfirm: () => void;
  onCancel: () => void;
};

// The two answers to a request that waits, to weaken the filter or to unblock apps.
export function RequestFooter({ phase, working, busy, onConfirm, onCancel }: RequestFooterProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  if (phase === 'expired') return null;
  return (
    <View style={styles.footer}>
      {/* Over the other one, which keeps its place: a tap on it as the wait ends still cancels. */}
      {phase === 'confirm' && (
        <Button
          variant="secondary"
          label={t('filter.request.confirmOpen')}
          disabled={working}
          onPress={onConfirm}
        />
      )}
      <Button
        label={t('filter.request.cancel')}
        // Confirmed, the request can no longer be taken back.
        disabled={busy}
        onPress={onCancel}
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
