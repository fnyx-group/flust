import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { BlocksStatus } from '@/features/blocks/app-blocks';
import { blocksDetail, blocksStatusLine, itemsText } from '@/features/blocks/labels';
import { Button } from '@/ui/button';
import { IconFlower } from '@/ui/icon-flower';
import { BlocksIcon } from '@/ui/icons';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const FLOWER = 112;

type BlocksStateProps = {
  status: BlocksStatus;
  busy: boolean;
  onChoose: () => void;
  onCheckAccess: () => void;
  onCheckAgain: () => void;
};

// Whether something is blocked, how much of it, and what to do when it no longer is. Drawn like the
// state of the filter.
export function BlocksState({
  status: { view, held },
  busy,
  onChoose,
  onCheckAccess,
  onCheckAgain,
}: BlocksStateProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  // Large text takes the place of the flower.
  const large = useLargeText();
  const on = view.state === 'on';
  const detail = blocksDetail(t, view);
  const action = actionOf(view);
  return (
    <View style={styles.state}>
      <View style={styles.header}>
        {large && (
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <BlocksIcon color={on ? colors.accentText : colors.textSecondary} />
          </View>
        )}
        <Text style={styles.status}>{blocksStatusLine(t, view)}</Text>
        {!large && <IconFlower icon={BlocksIcon} size={FLOWER} outlined={!on} />}
      </View>
      {on && (
        <>
          <Text style={styles.count}>{itemsText(t, held)}</Text>
          <Text style={styles.text}>{t('blocks.unknownNames')}</Text>
        </>
      )}
      {detail !== null && <Text style={styles.text}>{detail}</Text>}
      {action !== null && (
        <Button
          variant="secondary"
          label={t(`blocks.action.${action}`)}
          disabled={busy}
          onPress={
            {
              again: onChoose,
              giveAccess: onCheckAccess,
              access: onCheckAccess,
              check: onCheckAgain,
            }[action]
          }
        />
      )}
    </View>
  );
}

function actionOf(view: BlocksStatus['view']): 'again' | 'giveAccess' | 'access' | 'check' | null {
  switch (view.state) {
    case 'voided':
      return view.since ? null : 'again';
    case 'inactive':
      return view.reason === 'screen-time' ? 'giveAccess' : 'again';
    case 'unconfirmed':
    case 'unconfirmed-off':
      return 'access';
    case 'unknown':
      return 'check';
    case 'checking':
    case 'on':
    case 'off':
      return null;
  }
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
  count: {
    ...typography.body,
    color: colors.text,
  },
  text: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
}));
