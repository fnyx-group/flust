import { useState, type ReactNode } from 'react';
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
import { makeStyles, ThemeProvider, useTheme } from '@/ui/theme-context';

type Failure = { key: string; message: string };

const DIRECTORY = 'directory';

type HelpViewProps = {
  onBack: () => void;
  // Someone the person knows, from the screen that may read storage. It goes under the listening
  // lines, or under the emergency numbers of a country without one: a professional comes first.
  person?: ReactNode;
  // At the end, for someone who has added nobody.
  offer?: ReactNode;
};

// Calls and text messages open the phone's own apps, and the directory opens outside flust: flust
// itself sends nothing. The chosen country is not stored, and nothing records that this screen
// was opened. It reads the region of the phone and nothing else, neither storage nor the router, so
// that it also opens on the lock screen and where flust fails (help-in-place.tsx).
export function HelpView({ onBack, person, offer }: HelpViewProps) {
  const { dark } = useTheme();
  const styles = useStyles();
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

  const country = regionLabel(t, chosen);
  const address = displayUrl(HELP_DIRECTORY.url);
  const directoryFailure = failureOf(DIRECTORY);

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('help.back')}
        title={t('help.title')}
        intro
        onBack={onBack}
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
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.paragraph}>{t('help.intro')}</Text>
        {listen.length > 0 && (
          <View style={styles.section}>
            <SectionLabel>{t('help.listen')}</SectionLabel>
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
        {listen.length > 0 && person}
        <View style={styles.section}>
          <SectionLabel over="emergency">{t('help.emergencies')}</SectionLabel>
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
        {listen.length === 0 && person}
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
        {month !== null && <Text style={styles.checked}>{t('help.checked', { month })}</Text>}
        {offer}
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
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  paragraph: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  section: {
    gap: spacing.m,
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
