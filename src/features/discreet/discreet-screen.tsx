import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { applyIdentity, readIdentity, type Identity } from '@/features/discreet/identity';
import { IdentityChoice } from '@/features/discreet/identity-choice';
import { filterBridge } from '@/features/filter/filter-native';
import { notifier } from '@/features/reminders/notifier';
import {
  changesText,
  closesText,
  identityName,
  identitySubtitle,
  introText,
  platformOf,
  staysText,
} from '@/features/discreet/labels';
import { useGoBack } from '@/features/navigation/use-go-back';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

const IDENTITIES: readonly Identity[] = ['default', 'discreet'];

// The icon, and on Android the name, that the home screen shows. Nothing inside the app changes
// (docs/decisions/0060-discreet-mode.md).
export function DiscreetScreen() {
  const large = useLargeText();
  const styles = useStyles();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const platform = platformOf(Platform.OS);
  const [current, setCurrent] = useState<Identity | null>(null);
  const [chosen, setChosen] = useState<Identity | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void readIdentity().then((identity) => {
        if (!active) return;
        setCurrent(identity);
        setChosen((before) => before ?? identity);
      });
      return () => {
        active = false;
      };
    }, []),
  );

  // On Android the app closes as the entry it was opened from goes away: nothing more to show.
  // A notification already posted opens the app through the entry that was on when it was built,
  // so the reminders shown are removed and the filter's is built again, with the new small icon.
  async function apply() {
    if (chosen === null || busy) return;
    setBusy(true);
    setFailed(false);
    const applied = await applyIdentity(chosen);
    if (applied) {
      setCurrent(chosen);
      if (Platform.OS === 'android') {
        void notifier.clearDelivered();
        void filterBridge.describe();
      }
    } else {
      setFailed(true);
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(t('discreet.failed'));
    }
    setBusy(false);
  }

  const closes = closesText(t, platform);

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('discreet.back')}
        title={t('discreet.title')}
        intro
        onBack={goBack}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.intro}>{introText(t, platform)}</Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('discreet.choices')}
          style={large ? styles.list : styles.tiles}
        >
          {IDENTITIES.map((identity) => (
            <IdentityChoice
              key={identity}
              identity={identity}
              name={identityName(t, identity)}
              subtitle={identitySubtitle(t, identity, platform)}
              checked={identity === chosen}
              disabled={busy}
              onPress={() => setChosen(identity)}
            />
          ))}
        </View>
        {/* The button follows the warning in the scroll, so that no one reaches it without passing
        what it does, at any text size. */}
        <View style={styles.section}>
          {closes !== null && <Text style={styles.closes}>{closes}</Text>}
          {failed && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.failed}>
              {t('discreet.failed')}
            </Text>
          )}
          <Button
            label={t('discreet.apply')}
            disabled={busy || chosen === null || chosen === current}
            onPress={() => void apply()}
          />
        </View>
        <View style={styles.section}>
          <SectionLabel over="text">{t('discreet.changes')}</SectionLabel>
          <Text style={styles.text}>{changesText(t, platform)}</Text>
        </View>
        <View style={styles.section}>
          <SectionLabel over="text">{t('discreet.stays')}</SectionLabel>
          <Text style={styles.text}>{staysText(t, platform)}</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.l,
  },
  tiles: {
    flexDirection: 'row',
    gap: spacing.m,
  },
  list: {
    gap: spacing.s,
  },
  section: {
    gap: spacing.m,
  },
  intro: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  text: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  // What must not be missed before the button under it.
  closes: {
    ...typography.hintStrong,
    color: colors.text,
  },
  failed: {
    ...typography.body,
    color: colors.text,
  },
}));
