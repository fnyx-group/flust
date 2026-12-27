import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { FixedThemeScreen } from '@/features/appearance/fixed-theme-screen';
import { useRouter } from '@/features/navigation/use-router';
import { unlockText } from '@/features/ranks/labels';
import { fromUnlockParams, type UnlockScreenData } from '@/features/ranks/unlock-params';
import { Appearing, UnlockReveal, useOpening } from '@/features/ranks/unlock-reveal';
import { plainText } from '@/ui/accent';
import { Button } from '@/ui/button';
import { IconButton } from '@/ui/icon-button';
import { CloseIcon, NextIcon } from '@/ui/icons';
import { Marker } from '@/ui/marker';
import { Screen } from '@/ui/screen';
import { ScrollView } from '@/ui/scroll-view';
import { spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { Title } from '@/ui/title';

// The ranks or the seal were stored when this screen was opened (see useRankUnlockTrigger), so it
// only shows.
export function RankUnlockedScreen() {
  const params = useLocalSearchParams<{ ranks?: string; days?: string; seal?: string }>();
  const data = fromUnlockParams(params);
  if (data === null) return <Redirect href="/" />;
  if (data.kind === 'rank') return <RankUnlocked data={data} />;
  return (
    <FixedThemeScreen name="seal">
      <RankUnlocked data={data} />
    </FixedThemeScreen>
  );
}

// A rank has the color of its circle. A yearly seal shows the Ocean emblem with the seal mark at its
// center, on violet.
function RankUnlocked({ data }: { data: UnlockScreenData }) {
  const { colors, circleColors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const text = unlockText(t, data);
  const rank = data.kind === 'rank' ? data.unlock.highest : data.rank;
  const seal = data.kind === 'seal';
  const color = circleColors[rank.circle];
  const opening = useOpening();

  // Queued so that iOS does not drop it while VoiceOver reads the screen change.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibilityWithOptions(text.announcement, { queue: true });
  }, [text.announcement]);

  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton
          accessibilityLabel={t('ranks.unlocked.close')}
          icon={CloseIcon}
          onPress={() => router.back()}
        />
      </View>
      <ScrollView
        titled
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.middle}>
          <Appearing opening={opening} text="marker" label={text.label}>
            <Marker color={seal ? colors.text : color}>{text.label}</Marker>
          </Appearing>
          <UnlockReveal rank={rank} seal={seal} opening={opening} />
          <View style={styles.texts}>
            <Appearing opening={opening} text="name" label={plainText(text.name)} header>
              <Title type="unlockRankName" centered>
                {text.name}
              </Title>
            </Appearing>
            <Appearing opening={opening} text="line" label={text.line}>
              <Text style={styles.line}>{text.line}</Text>
            </Appearing>
            {text.others !== null && (
              <Appearing opening={opening} text="line" label={text.others}>
                <Text style={styles.others}>{text.others}</Text>
              </Appearing>
            )}
          </View>
        </View>
      </ScrollView>
      <View style={styles.actions}>
        <Button
          icon={NextIcon}
          color={seal ? undefined : color}
          label={t('ranks.unlocked.continue')}
          onPress={() => router.back()}
        />
        <Button
          label={t('ranks.unlocked.seeRanks')}
          variant="plain"
          onPress={() => router.replace('/ranks')}
        />
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // The close button and the actions stay in place: with large text, what is between them scrolls.
  header: {
    flexDirection: 'row',
  },
  scroll: {
    flex: 1,
  },
  // flexGrow centers the reveal in the free height.
  content: {
    flexGrow: 1,
  },
  middle: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingVertical: spacing.l,
  },
  texts: {
    alignItems: 'center',
    gap: spacing.m,
  },
  line: {
    ...typography.paragraph,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  others: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  actions: {
    gap: spacing.s,
    paddingTop: spacing.m,
  },
}));
