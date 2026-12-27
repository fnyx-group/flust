import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterView } from '@/domain/filter-state';
import { FilterFlower } from '@/features/filter/filter-flower';
import {
  filterStatusLine,
  reasonAction,
  reasonActionLabel,
  reasonText,
} from '@/features/filter/labels';
import { Button } from '@/ui/button';
import { FilterIcon, FilterOnIcon } from '@/ui/icons';
import { radii, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const FLOWER = 104;

type FilterStatusCardProps = {
  view: Exclude<FilterView, { state: 'unavailable' }>;
  busy: boolean;
  onEnable: () => void;
  onCheck: () => void;
  onFinishTurningOff: () => void;
  onNetworkSettings: () => void;
};

// Whether the filter protects, why not and what to do. Nothing here is red: none of it destroys
// anything. The filter takes the app's violet accent wherever it shows, not green, the color of the
// first circle, and only while it is on.
export function FilterStatusCard({
  view,
  busy,
  onEnable,
  onCheck,
  onFinishTurningOff,
  onNetworkSettings,
}: FilterStatusCardProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  // Large text takes the place of the flower.
  const large = useLargeText();
  const on = view.state === 'on';
  const Shield = on ? FilterOnIcon : FilterIcon;
  const action = view.state === 'inactive' ? reasonAction(view.reason) : null;
  return (
    <View style={[styles.card, on && styles.on]}>
      <View style={styles.header}>
        {large && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Shield color={on ? colors.accentText : colors.textSecondary} />
          </View>
        )}
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {filterStatusLine(t, view)}
        </Text>
        {!large && <FilterFlower size={FLOWER} outlined={!on} checked={on} />}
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
  on: {
    backgroundColor: colors.accentSurface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  status: {
    ...typography.quote,
    flex: 1,
    color: colors.text,
  },
  text: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
}));
