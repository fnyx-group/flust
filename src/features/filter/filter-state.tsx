import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { FilterView } from '@/domain/filter-state';
import {
  filterStatusLine,
  reasonAction,
  reasonActionLabel,
  reasonText,
} from '@/features/filter/labels';
import { Button } from '@/ui/button';
import { IconFlower } from '@/ui/icon-flower';
import { FilterIcon, FilterOnIcon } from '@/ui/icons';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const FLOWER = 112;

type FilterStateProps = {
  view: Exclude<FilterView, { state: 'unavailable' }>;
  busy: boolean;
  // Something else asks for the access to Screen Time: the sheet of the filter would open over it.
  accessAsked: boolean;
  onEnable: () => void;
  onCheck: () => void;
  onFinishTurningOff: () => void;
  onNetworkSettings: () => void;
  onVpnSettings: () => void;
};

// Whether the filter protects, why not and what to do. Nothing here is red: none of it destroys
// anything. The flower is full and violet only while the filter is on.
export function FilterState({
  view,
  busy,
  accessAsked,
  onEnable,
  onCheck,
  onFinishTurningOff,
  onNetworkSettings,
  onVpnSettings,
}: FilterStateProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  // Large text takes the place of the flower.
  const large = useLargeText();
  const on = view.state === 'on';
  const Shield = on ? FilterOnIcon : FilterIcon;
  const action = view.state === 'inactive' ? reasonAction(view.reason) : null;
  return (
    <View style={styles.state}>
      <View style={styles.header}>
        {large && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Shield color={on ? colors.accentText : colors.textSecondary} />
          </View>
        )}
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {filterStatusLine(t, view)}
        </Text>
        {!large && <IconFlower icon={Shield} size={FLOWER} outlined={!on} />}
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
          disabled={busy || accessAsked}
          onPress={action === 'enable' ? onEnable : onNetworkSettings}
        />
      )}
      {(view.state === 'no-answer' || view.state === 'offline' || view.state === 'lockdown') && (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          {t(`filter.${view.state}`)}
        </Text>
      )}
      {(view.state === 'no-answer' || view.state === 'lockdown') && (
        <Button
          variant="secondary"
          label={t('filter.inactive.private-dns.action')}
          disabled={busy}
          onPress={view.state === 'lockdown' ? onVpnSettings : onNetworkSettings}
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
            disabled={busy || accessAsked}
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
  state: {
    gap: spacing.l,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.rowGap,
  },
  status: {
    ...typography.heading,
    flex: 1,
    color: colors.text,
  },
  text: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
}));
