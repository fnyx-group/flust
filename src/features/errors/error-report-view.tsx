import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { shareReport } from '@/features/errors/share-report';
import { useErrorReport } from '@/features/errors/use-error-report';
import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ConfirmSheet } from '@/ui/confirm-sheet';
import { ErrorReportIcon, ShareIcon } from '@/ui/icons';
import { PrivateLine } from '@/ui/private-line';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { fonts, radii, spacing, typography } from '@/ui/theme';
import { makeStyles, ThemeProvider, useTheme } from '@/ui/theme-context';

// Shows the exact text the share sheet would carry before it opens, so the person can see that
// it holds nothing personal. Opened from About, and from safe mode.
export function ErrorReportView({ onBack }: { onBack: () => void }) {
  const styles = useStyles();
  const { t } = useTranslation();
  const { report, clearFailed, clear } = useErrorReport();
  const [shareFailed, setShareFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const hasEntries = report.status === 'ready' && report.count > 0;

  async function share(text: string) {
    setShareFailed(!(await shareReport(text)));
  }

  return (
    <Screen bottomInset>
      <BackHeader
        backLabel={t('errors.report.back')}
        title={t('errors.report.title')}
        intro
        onBack={onBack}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.paragraph}>{t('errors.report.intro')}</Text>
        {report.status === 'ready' && report.count === 0 && (
          <Text style={styles.empty}>{t('errors.report.empty')}</Text>
        )}
        {report.status === 'ready' && report.count > 0 && (
          // Dark in every theme, so that the text to read stands out from the screen.
          <ThemeProvider name="dark">
            <ReportCard text={report.text} />
          </ThemeProvider>
        )}
        <PrivateLine text={t('errors.report.nothingSent')} />
      </ScrollView>
      {/* Out of the scroll: the report can be long. */}
      {hasEntries && (
        <View style={styles.footer}>
          {clearFailed && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
              {t('errors.report.clearFailed')}
            </Text>
          )}
          {shareFailed && (
            <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.notice}>
              {t('errors.report.shareFailed')}
            </Text>
          )}
          <Button
            icon={ShareIcon}
            label={t('errors.report.share')}
            accessibilityHint={t('errors.report.shareHint')}
            onPress={() => void share(report.text)}
          />
          <Button
            variant="destructive"
            label={t('errors.report.clear')}
            onPress={() => setConfirming(true)}
          />
        </View>
      )}
      <ConfirmSheet
        visible={confirming}
        title={t('errors.report.confirm.title')}
        message={t('errors.report.confirm.message')}
        cancelLabel={t('errors.report.confirm.cancel')}
        confirmLabel={t('errors.report.confirm.clear')}
        destructive
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          setShareFailed(false);
          void clear();
        }}
      />
    </Screen>
  );
}

function ReportCard({ text }: { text: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.label}>{t('errors.report.preview')}</Text>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <ErrorReportIcon color={colors.text} />
        </View>
      </View>
      <Text selectable style={styles.report}>
        {text}
      </Text>
    </View>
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
  empty: {
    ...typography.row,
    color: colors.text,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.m,
  },
  label: {
    ...typography.sectionLabel,
    flex: 1,
    color: colors.text,
  },
  card: {
    gap: spacing.l,
    padding: spacing.card,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.surface,
  },
  report: {
    ...typography.paragraphSmall,
    fontFamily: fonts.mono,
    color: colors.textSecondary,
  },
  notice: {
    ...typography.paragraphSmall,
    color: colors.text,
  },
  footer: {
    gap: spacing.m,
    paddingTop: spacing.m,
  },
}));
