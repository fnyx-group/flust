import type { TFunction } from 'i18next';
import { useState } from 'react';
import { AccessibilityInfo, Linking, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { appVersion } from '@/features/settings/app-version';
import {
  ASSOCIATION_URL,
  privacyUrl,
  SOURCE_URL,
  SUPPORT_URL,
  WEBSITE_URL,
} from '@/features/settings/labels';
import { displayUrl } from '@/features/shared/display-url';
import { BackHeader } from '@/ui/back-header';
import { AppIcon } from '@/ui/brand/app-icon';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { scaledType } from '@/ui/scaled-type';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { maxFontScale, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

const MARK = 62;

const LINKS = [
  { label: 'about.website', url: WEBSITE_URL },
  { label: 'about.source', url: SOURCE_URL },
  { label: 'about.associationLink', url: ASSOCIATION_URL },
  { label: 'about.support', url: SUPPORT_URL },
] as const;

// Links open outside flust, in the browser or the app that handles the address: flust itself
// sends nothing. Screen readers hear the address with each link, so it can be checked first.
export function AboutScreen() {
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t, i18n } = useTranslation();
  const links = [...LINKS, { label: 'about.privacy', url: privacyUrl(i18n.language) }] as const;
  const version = appVersion();
  const [failed, setFailed] = useState<string | null>(null);
  const brandScale = useTextScale(maxFontScale.brand);

  // Such as on a phone without a browser.
  async function open(url: string) {
    setFailed(null);
    try {
      await Linking.openURL(url);
    } catch {
      setFailed(url);
      // On both platforms: a live region on a line that has just appeared is not read reliably.
      AccessibilityInfo.announceForAccessibility(failure(t, url));
    }
  }

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('about.back')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={styles.brand} accessible accessibilityRole="header">
            <AppIcon size={MARK} />
            <Text
              allowFontScaling={false}
              style={[scaledType(typography.brandStacked, brandScale), styles.name]}
            >
              {t('app.name')}
            </Text>
          </View>
          {version !== undefined && (
            <Text style={styles.version}>{t('about.version', { version })}</Text>
          )}
          <Text style={styles.version}>{t('about.byline')}</Text>
        </View>
        <Text style={styles.intro}>{t('about.intro')}</Text>
        <RowGroup>
          {links.map(({ label, url }) => (
            <LinkRow
              key={url}
              label={t(label)}
              url={url}
              failed={failed === url}
              onPress={() => void open(url)}
            />
          ))}
          {/* Each platform lists what its own release build ships (docs/decisions/0043-third-party-licenses.md). */}
          <NavRow label={t('about.licenses')} onPress={() => router.push('/licenses')} />
          <NavRow label={t('about.errorReport')} onPress={() => router.push('/error-report')} />
        </RowGroup>
        <View style={styles.section}>
          <SectionLabel over="text">{t('about.doesNotTitle')}</SectionLabel>
          <View style={styles.lines}>
            <Text style={styles.body}>{t('about.doesNot')}</Text>
            {/* Only the Android filter uses the network (docs/decisions/0033-android-filter-network-access.md). */}
            {Platform.OS === 'android' && (
              <Text style={styles.body}>{t('about.filterNetwork')}</Text>
            )}
          </View>
        </View>
        <View style={styles.section}>
          <SectionLabel over="text">{t('about.associationTitle')}</SectionLabel>
          <Text style={styles.body}>{t('about.association')}</Text>
        </View>
        <Text style={styles.license}>{t('about.license')}</Text>
      </ScrollView>
    </Screen>
  );
}

const failure = (t: TFunction, url: string) => t('help.linkFailed', { address: displayUrl(url) });

type LinkRowProps = { label: string; url: string; failed: boolean; onPress: () => void };

// When the link cannot open, the address to use by hand shows under the row that was tapped, as on
// the help screen.
function LinkRow({ label, url, failed, onPress }: LinkRowProps) {
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View>
      <NavRow
        label={label}
        accessibilityRole="link"
        accessibilityHint={t('about.linkHint', { address: displayUrl(url) })}
        onPress={onPress}
      />
      {failed && (
        <Text accessibilityRole="alert" style={styles.failure}>
          {failure(t, url)}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  identity: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
    marginBottom: spacing.s,
  },
  name: {
    includeFontPadding: false,
    color: colors.text,
  },
  version: {
    ...typography.bodyLarge,
    textAlign: 'center',
    color: colors.textSecondary,
  },
  intro: {
    ...typography.paragraph,
    color: colors.textSecondary,
  },
  section: {
    gap: spacing.m,
  },
  lines: {
    gap: spacing.l,
  },
  body: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  failure: {
    ...typography.paragraphSmall,
    paddingBottom: spacing.m,
    color: colors.text,
  },
  license: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
