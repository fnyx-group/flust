import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { filterOffer } from '@/features/filter/filter-offer';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { HintCard } from '@/ui/hint-card';
import { WarningIcon } from '@/ui/icons';
import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Erasing cannot be undone, so it takes two steps: this screen says what goes, then a sheet asks
// once more, with cancelling as the main choice. Red marks the loss, and a last line reminds that a
// lapse never needs it. Shown from the settings, and from safe mode, where storage cannot be opened.
export function EraseView({ onBack, onErase }: { onBack: () => void; onErase: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const { erase } = filterOffer();
  const { more, watch } = useMoreBelow();

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('erase.back')} title={t('erase.title')} intro onBack={onBack} />
      <ScrollView
        {...watch}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.goes}>
          <Text style={styles.what}>{t('erase.what')}</Text>
          <Text style={styles.what}>{t(erase.what)}</Text>
        </View>
        <HintCard tone="danger" icon={WarningIcon} title={t('erase.final')}>
          {t('erase.noRecovery')}
        </HintCard>
        <Text style={styles.what}>{t('erase.lapseHint')}</Text>
      </ScrollView>
      <View style={styles.footer}>
        <MoreBelow shown={more} />
        <Button variant="danger" label={t('erase.continue')} onPress={() => setConfirming(true)} />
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
  goes: {
    gap: spacing.m,
  },
  footer: {
    gap: spacing.xs,
    paddingTop: spacing.m,
  },
}));
