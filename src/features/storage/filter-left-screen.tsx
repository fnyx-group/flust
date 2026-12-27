import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { eraseFilter } from '@/data/native';
import { succeedsInTime } from '@/lib/erase-steps';
import { Button } from '@/ui/button';
import { NextIcon } from '@/ui/icons';
import { Screen } from '@/ui/screen';
import { ScreenTitle } from '@/ui/screen-title';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// After an erase that took everything but the iPhone filter, which lives in Apple's store
// (docs/decisions/0057-ios-content-filter.md). Nothing is left to protect, so it locks nobody out:
// "Continue" opens flust as new. Trying again belongs to the erase just asked for, so it needs no
// wait, and only this screen offers it: once flust is open, turning off a filter still there takes
// the 20 minutes. The store did not say that it is empty, so the filter may be on or not. Storage
// is still closed here, so flust has not taken the filter for one the person wants.
export function FilterLeftScreen({ onContinue }: { onContinue: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const [trying, setTrying] = useState(false);
  const [failed, setFailed] = useState(false);
  const running = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function tryAgain() {
    if (running.current) return;
    running.current = true;
    setTrying(true);
    setFailed(false);
    const cleared = await succeedsInTime(eraseFilter);
    running.current = false;
    if (!mounted.current) return;
    if (cleared) {
      onContinue();
      return;
    }
    setTrying(false);
    setFailed(true);
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t('erase.filterLeft.failed'));
    }
  }

  return (
    <Screen bottomInset>
      <ScrollView
        titled
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <ScreenTitle>{t('erase.filterLeft.title')}</ScreenTitle>
        <Text style={styles.paragraph}>{t('erase.filterLeft.body')}</Text>
        <Text style={styles.paragraph}>{t('erase.filterLeft.settings')}</Text>
        <Text style={styles.paragraph}>{t('erase.filterLeft.later')}</Text>
      </ScrollView>
      <View style={styles.actions}>
        {failed && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
            {t('erase.filterLeft.failed')}
          </Text>
        )}
        <Button
          icon={NextIcon}
          label={t('erase.filterLeft.retry')}
          disabled={trying}
          onPress={() => void tryAgain()}
        />
        <Button
          variant="secondary"
          label={t('erase.filterLeft.continue')}
          disabled={trying}
          onPress={onContinue}
        />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.l,
    paddingBottom: spacing.l,
  },
  paragraph: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  actions: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
