import { Linking, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { useRouter } from '@/features/navigation/use-router';
import { appVersion } from '@/features/settings/app-version';
import { ASSOCIATION_URL, SOURCE_URL, SUPPORT_URL, WEBSITE_URL } from '@/features/settings/labels';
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

// Links open outside flust, in the browser or the app that handles the address: flust itself
// sends nothing. Screen readers hear the address with each link, so it can be checked first.
export function AboutScreen() {
  const styles = useStyles();
  const router = useRouter();
  const goBack = useGoBack('/settings');
  const { t } = useTranslation();
  const version = appVersion();
  const brandScale = useTextScale(maxFontScale.brand);

  function open(url: string) {
    Linking.openURL(url).catch(() => undefined);
  }

  return (
    <Screen bottomInset>
      <BackHeader backLabel={t('about.back')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
          <NavRow
            label={t('about.website')}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(WEBSITE_URL) })}
            onPress={() => open(WEBSITE_URL)}
          />
          <NavRow
            label={t('about.source')}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(SOURCE_URL) })}
            onPress={() => open(SOURCE_URL)}
          />
          <NavRow
            label={t('about.associationLink')}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(ASSOCIATION_URL) })}
            onPress={() => open(ASSOCIATION_URL)}
          />
          <NavRow
            label={t('about.support')}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(SUPPORT_URL) })}
            onPress={() => open(SUPPORT_URL)}
          />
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
  license: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
