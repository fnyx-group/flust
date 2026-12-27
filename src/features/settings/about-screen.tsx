import { useRouter } from 'expo-router';
import type { ComponentType } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useGoBack } from '@/features/navigation/use-go-back';
import { appVersion } from '@/features/settings/app-version';
import { ASSOCIATION_URL, SOURCE_URL, SUPPORT_URL, WEBSITE_URL } from '@/features/settings/labels';
import { displayUrl } from '@/features/shared/display-url';
import { BackHeader } from '@/ui/back-header';
import { AppIcon } from '@/ui/brand/app-icon';
import { IconTile } from '@/ui/icon-tile';
import { CodeIcon } from '@/ui/icons/code-icon';
import { DocumentIcon } from '@/ui/icons/document-icon';
import { GlobeIcon } from '@/ui/icons/globe-icon';
import { HeartIcon } from '@/ui/icons/heart-icon';
import type { IconProps } from '@/ui/icons/line-icon';
import { LockIcon } from '@/ui/icons/lock-icon';
import { MessageIcon } from '@/ui/icons/message-icon';
import { NavRow } from '@/ui/nav-row';
import { RowGroup } from '@/ui/row-group';
import { scaledType } from '@/ui/scaled-type';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { maxFontScale, radii, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTextScale } from '@/ui/use-text-scale';

// Links open outside flust, in the browser or the app that handles the address: flust itself
// sends nothing. Screen readers hear the address with each link, so it can be checked first.
export function AboutScreen() {
  const { colors } = useTheme();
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
      <BackHeader backLabel={t('about.back')} title={t('about.title')} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <AppIcon size={64} />
          <View style={styles.identity}>
            <Text
              allowFontScaling={false}
              style={[scaledType(typography.brandLockup, brandScale), styles.name]}
            >
              {t('app.name')}
            </Text>
            {version !== undefined && (
              <Text style={styles.version}>{t('about.version', { version })}</Text>
            )}
            <Text style={styles.byline}>{t('about.byline')}</Text>
          </View>
        </View>
        <View style={styles.facts}>
          <Fact icon={LockIcon} color={colors.calm} text={t('about.privacy')} />
          <Fact icon={CodeIcon} color={colors.moment} text={t('about.license')} />
        </View>
        <View style={styles.section}>
          <SectionLabel color={colors.accentText}>{t('app.name')}</SectionLabel>
          <Text style={styles.body}>{t('about.intro')}</Text>
        </View>
        <View style={styles.section}>
          <SectionLabel color={colors.accentText}>{t('about.doesNotTitle')}</SectionLabel>
          <View style={styles.lines}>
            <Text style={styles.body}>{t('about.doesNot')}</Text>
            {/* Only the Android filter uses the network (docs/decisions/0033-android-filter-network-access.md). */}
            {Platform.OS === 'android' && (
              <Text style={styles.body}>{t('about.filterNetwork')}</Text>
            )}
          </View>
        </View>
        <View style={styles.section}>
          <SectionLabel color={colors.accentText}>{t('about.associationTitle')}</SectionLabel>
          <Text style={styles.body}>{t('about.association')}</Text>
        </View>
        <RowGroup>
          <NavRow
            label={t('about.website')}
            icon={{ icon: GlobeIcon, color: colors.accentText }}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(WEBSITE_URL) })}
            onPress={() => open(WEBSITE_URL)}
          />
          <NavRow
            label={t('about.source')}
            icon={{ icon: CodeIcon, color: colors.accent }}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(SOURCE_URL) })}
            onPress={() => open(SOURCE_URL)}
          />
          <NavRow
            label={t('about.associationLink')}
            icon={{ icon: HeartIcon, color: colors.calm }}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(ASSOCIATION_URL) })}
            onPress={() => open(ASSOCIATION_URL)}
          />
          <NavRow
            label={t('about.support')}
            icon={{ icon: MessageIcon, color: colors.moment }}
            accessibilityRole="link"
            accessibilityHint={t('about.linkHint', { address: displayUrl(SUPPORT_URL) })}
            onPress={() => open(SUPPORT_URL)}
          />
          {/* Each platform lists what its own release build ships (docs/decisions/0043-third-party-licenses.md). */}
          <NavRow
            label={t('about.licenses')}
            icon={{ icon: DocumentIcon, color: colors.textSecondary }}
            onPress={() => router.push('/licenses')}
          />
          <NavRow
            label={t('about.errorReport')}
            icon={{ icon: DocumentIcon, color: colors.textSecondary }}
            onPress={() => router.push('/error-report')}
          />
        </RowGroup>
      </ScrollView>
    </Screen>
  );
}

type FactProps = { icon: ComponentType<IconProps>; color: string; text: string };

function Fact({ icon, color, text }: FactProps) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <IconTile icon={icon} color={color} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: {
    gap: spacing.xl,
    paddingBottom: spacing.xl,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  identity: {
    flexShrink: 1,
  },
  name: {
    color: colors.text,
  },
  version: {
    ...typography.row,
    color: colors.accentText,
  },
  byline: {
    ...typography.body,
    color: colors.textSecondary,
  },
  facts: {
    gap: spacing.l,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.l,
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
  factText: {
    ...typography.paragraph,
    flex: 1,
    paddingTop: spacing.xs,
    color: colors.text,
  },
}));
