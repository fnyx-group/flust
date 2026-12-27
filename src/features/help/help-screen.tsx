import { useState } from 'react';
import { AccessibilityInfo, Linking, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  dialUrl,
  HELP_DIRECTORY,
  helpEntries,
  helpRegionFor,
  oldestCheck,
  type HelpAction,
  type HelpEntry,
  type HelpRegion,
} from '@/domain/help-resources';
import { deviceRegion } from '@/features/help/device-region';
import { HelpRows } from '@/features/help/help-row';
import {
  checkedMonth,
  openFailedMessage,
  regionLabel,
  regionOptions,
} from '@/features/help/labels';
import { openHelp } from '@/features/help/open-help';
import { useGoBack } from '@/features/navigation/use-go-back';
import { displayUrl } from '@/features/shared/display-url';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { DirectoryIcon, LanguageIcon } from '@/ui/icons';
import { OptionSheet } from '@/ui/option-sheet';
import { RowGroup } from '@/ui/row-group';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { TagButton } from '@/ui/tag';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, PaleGround, ThemeProvider, useTheme } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { WaveBand } from '@/ui/wave-band';

type Failure = { key: string; message: string };

const DIRECTORY = 'directory';

// Low, so that the first number to call stays near the top.
const WAVE = { height: 72, lines: 24 } as const;

export function HelpScreen() {
  return (
    <PaleGround>
      <Help />
    </PaleGround>
  );
}

// Calls and text messages open the phone's own apps, and the directory opens outside flust: flust
// itself sends nothing. The chosen country is not stored, and nothing records that this screen
// was opened.
function Help() {
  const { colors, dark } = useTheme();
  const styles = useStyles();
  const goBack = useGoBack('/settings');
  const { t, i18n } = useTranslation();
  const [region] = useState(deviceRegion);
  const [chosen, setChosen] = useState<HelpRegion>(() => helpRegionFor(region));
  const [picking, setPicking] = useState(false);
  // The row that could not open, by entry id or "directory", and what to do by hand.
  const [failure, setFailure] = useState<Failure | null>(null);

  const entries = helpEntries(chosen, region);
  const listen = entries.filter((entry) => entry.kind === 'listen');
  const emergency = entries.filter((entry) => entry.kind === 'emergency');
  // The directory shows with every country, so its check counts too.
  const month = checkedMonth(i18n.language, oldestCheck([...entries, HELP_DIRECTORY]));

  // Announced on both platforms: an Android live region on a line that has just appeared is not
  // read reliably.
  async function open(url: string, failed: Failure) {
    setFailure(null);
    if ((await openHelp((target) => Linking.openURL(target), url)) === 'opened') return;
    setFailure(failed);
    AccessibilityInfo.announceForAccessibility(failed.message);
  }

  function openEntry(entry: HelpEntry, action: HelpAction) {
    void open(dialUrl(entry, action), {
      key: entry.id,
      message: openFailedMessage(t, entry, action),
    });
  }

  function failureOf(key: string): string | null {
    return failure?.key === key ? failure.message : null;
  }

  function choose(next: HelpRegion) {
    setChosen(next);
    setFailure(null);
  }

  // The wave only decorates: with large text, the numbers take its room.
  const large = useLargeText();
  const country = regionLabel(t, chosen);
  const address = displayUrl(HELP_DIRECTORY.url);
  const directoryFailure = failureOf(DIRECTORY);

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('help.back')}
        title={t('help.title')}
        onBack={goBack}
        action={
          <TagButton
            icon={LanguageIcon}
            label={country}
            accessibilityLabel={[t('help.country'), country].join(', ')}
            accessibilityHint={t('help.countryHint')}
            onPress={() => setPicking(true)}
          />
        }
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.paragraph}>{t('help.intro')}</Text>
        {!large && <WaveBand height={WAVE.height} lines={WAVE.lines} />}
        {listen.length > 0 && (
          <View style={styles.section}>
            <SectionLabel color={colors.text}>{t('help.listen')}</SectionLabel>
            <RowGroup>
              {listen.map((entry) => (
                <HelpRows
                  key={entry.id}
                  entry={entry}
                  onOpen={openEntry}
                  failure={failureOf(entry.id)}
                />
              ))}
            </RowGroup>
          </View>
        )}
        <View style={styles.section}>
          <SectionLabel color={colors.danger}>{t('help.emergencies')}</SectionLabel>
          <RowGroup>
            {emergency.map((entry) => (
              <HelpRows
                key={entry.id}
                entry={entry}
                onOpen={openEntry}
                failure={failureOf(entry.id)}
              />
            ))}
          </RowGroup>
        </View>
        <View style={styles.section}>
          <Text style={styles.footerText}>{t('help.directoryIntro')}</Text>
          <Button
            variant="secondary"
            icon={DirectoryIcon}
            label={t('help.directory')}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address })}
            onPress={() =>
              void open(HELP_DIRECTORY.url, {
                key: DIRECTORY,
                message: t('help.linkFailed', { address }),
              })
            }
          />
          {directoryFailure !== null && (
            <Text accessibilityRole="alert" style={styles.failure}>
              {directoryFailure}
            </Text>
          )}
        </View>
        <View style={styles.footer}>
          <Text style={styles.footerText}>{t('help.footer')}</Text>
          {month !== null && <Text style={styles.checked}>{t('help.checked', { month })}</Text>}
        </View>
      </ScrollView>
      {/* The sheet has the theme of the app, as every other one. */}
      <ThemeProvider name={dark ? 'dark' : 'light'}>
        <OptionSheet
          visible={picking}
          title={t('help.country')}
          closeLabel={t('onboarding.close')}
          options={regionOptions(t, i18n.language)}
          selected={chosen}
          onSelect={choose}
          onClose={() => setPicking(false)}
        />
      </ThemeProvider>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // As wide as the screen, since a scroll cuts the wave at its edges.
  scroll: {
    marginHorizontal: -spacing.screen,
  },
  content: {
    gap: spacing.xl,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.xl,
  },
  paragraph: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  section: {
    gap: spacing.m,
  },
  footer: {
    gap: spacing.l,
  },
  footerText: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  checked: {
    ...typography.body,
    color: colors.textSecondary,
  },
  failure: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
}));
