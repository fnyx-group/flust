import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { TrashIcon, WarningIcon, WaveIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Erasing cannot be undone, so it takes two steps: this screen says what goes, then a sheet asks
// once more, with cancelling as the main choice. Red marks the loss, and a calm card reminds that
// a lapse never needs it. Shown from the settings, and from safe mode, where storage cannot be
// opened.
export function EraseView({ onBack, onErase }: { onBack: () => void; onErase: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const { erase } = filterOffer();

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('erase.back')} title={t('erase.title')} intro onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.what}>{t('erase.what')}</Text>
        {erase !== null && <Text style={styles.what}>{t(erase.what)}</Text>}
        <HintCard tone="danger" icon={WarningIcon}>
          {t('erase.noRecovery')}
        </HintCard>
        <HintCard tone="calm" icon={WaveIcon}>
          {t('erase.lapseHint')}
        </HintCard>
      </ScrollView>
      <View style={styles.footer}>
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
        message={t(erase?.confirm ?? 'erase.confirm.message')}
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
    gap: spacing.l,
    paddingBottom: spacing.xl,
  },
  what: {
    ...typography.paragraph,
    color: colors.text,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
