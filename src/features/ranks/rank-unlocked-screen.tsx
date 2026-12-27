import { Redirect, useRouter, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, Animated, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { unlockText } from '@/features/ranks/labels';
import { fromUnlockParams, type UnlockScreenData } from '@/features/ranks/unlock-params';
import { revealTextStyle, UnlockReveal, useRevealProgress } from '@/features/ranks/unlock-reveal';
import { Button } from '@/ui/button';
import { NextIcon } from '@/ui/icons';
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
  return <RankUnlocked data={data} />;
}

// A yearly seal shows the Ocean emblem with the seal mark at its center.
function RankUnlocked({ data }: { data: UnlockScreenData }) {
  const { circleColors } = useTheme();
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const text = unlockText(t, data);
  const rank = data.kind === 'rank' ? data.unlock.highest : data.rank;
  const progress = useRevealProgress();

  // Queued so that iOS does not drop it while VoiceOver reads the screen change.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibilityWithOptions(text.announcement, { queue: true });
  }, [text.announcement]);

  return (
    <Screen bottomInset>
      <ScrollView
        titled
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.middle}>
          <Animated.View style={revealTextStyle(progress)}>
            <Marker color={circleColors[rank.circle]}>{text.label}</Marker>
          </Animated.View>
          <UnlockReveal rank={rank} seal={data.kind === 'seal'} progress={progress} />
          <Animated.View style={[styles.texts, revealTextStyle(progress)]}>
            <Title type="unlockRankName" centered>
              {text.name}
            </Title>
            <Text style={styles.line}>{text.line}</Text>
            {text.others !== null && <Text style={styles.others}>{text.others}</Text>}
          </Animated.View>
        </View>
        <View style={styles.actions}>
          <Button
            icon={NextIcon}
            label={t('ranks.unlocked.continue')}
            onPress={() => router.back()}
          />
          <Button
            label={t('ranks.unlocked.seeRanks')}
            variant="plain"
            onPress={() => router.dismissTo('/ranks')}
          />
        </View>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  // flexGrow centers the reveal in the free height, and lets the screen scroll with large text.
  content: {
    flexGrow: 1,
  },
  middle: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    paddingVertical: spacing.xl,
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
  },
}));
