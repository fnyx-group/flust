import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { applyIdentity, readIdentity, type Identity } from '@/features/discreet/identity';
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
import { NotebookAppIcon } from '@/features/discreet/notebook-app-icon';
import { useGoBack } from '@/features/navigation/use-go-back';
import { AppIcon } from '@/ui/brand/app-icon';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { RadioMark } from '@/ui/radio-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

const IDENTITIES: readonly Identity[] = ['default', 'discreet'];

// The icon, and on Android the name, that the home screen shows. Nothing inside the app changes
// (docs/decisions/0060-discreet-mode.md).
export function DiscreetScreen() {
  const { colors } = useTheme();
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
      <BackHeader backLabel={t('discreet.back')} title={t('discreet.title')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.body}>{introText(t, platform)}</Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('discreet.choices')}
          style={styles.card}
        >
          {IDENTITIES.map((identity, index) => {
            const checked = identity === chosen;
            return (
              <Pressable
                key={identity}
                accessibilityRole="radio"
                accessibilityState={{ checked, disabled: busy }}
                disabled={busy}
                onPress={() => setChosen(identity)}
                style={({ pressed }) => [
                  styles.row,
                  index > 0 && styles.separated,
                  pressed && styles.pressed,
                ]}
              >
                <RadioMark checked={checked} />
                {identity === 'discreet' ? (
                  <NotebookAppIcon size={sizes.identityIcon} />
                ) : (
                  <AppIcon size={sizes.identityIcon} />
                )}
                <View style={styles.text}>
                  <Text style={styles.name}>{identityName(t, identity)}</Text>
                  <Text style={styles.subtitle}>{identitySubtitle(t, identity, platform)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.section}>
          <SectionLabel color={colors.accentText}>{t('discreet.changes')}</SectionLabel>
          <Text style={styles.body}>{changesText(t, platform)}</Text>
        </View>
        <View style={styles.section}>
          <SectionLabel color={colors.accentText}>{t('discreet.stays')}</SectionLabel>
          <View style={styles.lines}>
            <Text style={styles.body}>{staysText(t, platform)}</Text>
            <Text style={styles.body}>{t('discreet.previews')}</Text>
          </View>
        </View>
        {closes !== null && <Text style={styles.secondary}>{closes}</Text>}
        <Button
          label={t('discreet.apply')}
          disabled={busy || chosen === null || chosen === current}
          onPress={() => void apply()}
        />
        {failed && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.body}>
            {t('discreet.failed')}
          </Text>
        )}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xxl,
    paddingBottom: spacing.l,
  },
  section: {
    gap: spacing.m,
  },
  lines: {
    gap: spacing.l,
  },
  body: {
    ...typography.body,
    color: colors.text,
  },
  secondary: {
    ...typography.body,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    overflow: 'hidden',
  },
  row: {
    minHeight: sizes.row,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    paddingHorizontal: spacing.rowHorizontal,
    paddingVertical: spacing.rowVertical,
  },
  separated: {
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  name: {
    ...typography.row,
    color: colors.text,
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
  },
}));
