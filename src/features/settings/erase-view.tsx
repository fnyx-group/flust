import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { IconFlower } from '@/ui/icon-flower';
import { TrashIcon, WarningIcon, WaveIcon } from '@/ui/icons';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const FLOWER = 148;

// Erasing cannot be undone, so it takes two steps: this screen says what goes, then a sheet asks
// once more, with cancelling as the main choice. Red marks the loss, and a quiet card reminds that
// a lapse never needs it: no violet here, the color of what goes well. Shown from the settings, and
// from safe mode, where storage cannot be opened.
export function EraseView({ onBack, onErase }: { onBack: () => void; onErase: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const { erase } = filterOffer();
  // Large text takes the place of the flower.
  const large = useLargeText();
  const { more, watch } = useMoreBelow();

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('erase.back')} title={t('erase.title')} intro onBack={onBack} />
      <ScrollView
        {...watch}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.what}>{t('erase.what')}</Text>
        <Text style={styles.what}>{t(erase.what)}</Text>
        {!large && (
          <View style={styles.flower}>
            <IconFlower petals={4} icon={TrashIcon} size={FLOWER} color={colors.danger} />
          </View>
        )}
        <HintCard tone="danger" icon={WarningIcon} title={t('erase.final')}>
          {t('erase.noRecovery')}
        </HintCard>
        <HintCard tone="quiet" icon={WaveIcon}>
          {t('erase.lapseHint')}
        </HintCard>
      </ScrollView>
      <View style={styles.footer}>
        <MoreBelow shown={more} />
        <Button
          variant="danger"
          icon={TrashIcon}
          label={t('erase.continue')}
          onPress={() => setConfirming(true)}
        />
        <Button variant="plain" label={t('erase.cancel')} onPress={onBack} />
      </View>
      <ConfirmSheet
        visible={confirming}
        title={t('erase.confirm.title')}
        message={t(erase.confirm)}
        cancelLabel={t('erase.confirm.cancel')}
        confirmLabel={t('erase.confirm.erase')}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          onErase();
        }}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  what: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  flower: {
    alignItems: 'center',
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
