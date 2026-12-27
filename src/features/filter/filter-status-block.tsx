import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterView } from '@/domain/filter-state';
import {
  filterStatusLine,
  reasonAction,
  reasonActionLabel,
  reasonText,
  requestLine,
} from '@/features/filter/labels';
import type { PendingRequest } from '@/features/filter/use-filter-request';
import { Button } from '@/ui/button';
import { FilterIcon, FilterOnIcon } from '@/ui/icons';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type FilterStatusBlockProps = {
  view: Exclude<FilterView, { state: 'unavailable' }>;
  pending: PendingRequest | null;
  busy: boolean;
  // The request is being saved or applied.
  applying: boolean;
  onEnable: () => void;
  onCheck: () => void;
  onFinishTurningOff: () => void;
  onNetworkSettings: () => void;
  onCancelRequest: () => void;
  onConfirmRequest: () => void;
};

// The top of the filter screen: whether it protects, why not and what to do, and the request to
// weaken it while it waits. Nothing here is red: none of it destroys anything. The filter takes
// the app's violet accent wherever it shows, not green, the color of the first circle.
export function FilterStatusBlock({
  view,
  pending,
  busy,
  applying,
  onEnable,
  onCheck,
  onFinishTurningOff,
  onNetworkSettings,
  onCancelRequest,
  onConfirmRequest,
}: FilterStatusBlockProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const StatusIcon = view.state === 'on' ? FilterOnIcon : FilterIcon;
  const action = view.state === 'inactive' ? reasonAction(view.reason) : null;
  const line = pending === null ? null : requestLine(t, pending);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <StatusIcon color={view.state === 'on' ? colors.accentText : colors.textSecondary} />
        </View>
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {filterStatusLine(t, view)}
        </Text>
      </View>
      {view.state === 'inactive' && (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          {reasonText(t, view.reason)}
        </Text>
      )}
      {view.state === 'inactive' && view.reason !== 'lists' && action !== null && (
        <Button
          variant="secondary"
          label={reasonActionLabel(t, view.reason)}
          disabled={busy}
          onPress={action === 'enable' ? onEnable : onNetworkSettings}
        />
      )}
      {view.state === 'off' && view.held === true && (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          {t('filter.screenTime.mayReturn')}
        </Text>
      )}
      {view.state === 'unconfirmed-off' && (
        <Button
          variant="secondary"
          label={t('filter.screenTime.unconfirmed.action')}
          disabled={busy}
          onPress={onFinishTurningOff}
        />
      )}
      {view.state === 'unconfirmed' && (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.text}>
            {t(`filter.screenTime.unconfirmed.${view.held ? 'held' : 'missing'}`)}
          </Text>
          <Button
            variant="secondary"
            label={t('filter.screenTime.unconfirmed.action')}
            disabled={busy}
            onPress={onEnable}
          />
        </>
      )}
      {view.state === 'unknown' && (
        <Button variant="secondary" label={t('filter.check')} disabled={busy} onPress={onCheck} />
      )}
      {pending !== null && line !== null && (
        <View style={styles.request}>
          <Text accessibilityLiveRegion="polite" style={styles.requestLine}>
            {line}
          </Text>
          {pending.phase === 'waiting' && (
            <Text style={styles.text}>{t('filter.request.why')}</Text>
          )}
          {pending.phase === 'confirm' && (
            <Button
              label={t('filter.request.confirmOpen')}
              variant="secondary"
              disabled={busy}
              onPress={onConfirmRequest}
            />
          )}
          <Button
            label={t('filter.request.cancel')}
            variant="plain"
            // Confirmed, the request can no longer be taken back.
            disabled={applying}
            onPress={onCancelRequest}
          />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  status: {
    ...typography.row,
    flex: 1,
    color: colors.text,
  },
  text: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  request: {
    gap: spacing.m,
  },
  requestLine: {
    ...typography.row,
    color: colors.text,
  },
}));
