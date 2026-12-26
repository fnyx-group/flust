import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { rankLineText } from '@/features/home/labels';
import { RankEmblem } from '@/ui/rank-emblem';
import { SealMark } from '@/ui/seal-mark';
import { pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type RankLineProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

// Ranks reached here are not stored: the unlock screen stores a rank when it shows it, so that
// unlocked and announced stay the same thing. Until then the total alone gives the right rank.
// With a rank, the standing only changes once a day, so ticks in between do not re-render.
// The parts wrap under each other, still centered, when large text makes the line too long.
export function RankLine({ journey, unlockedRanks, announcedSeal }: RankLineProps) {
  const styles = useStyles();
  const router = useRouter();
  const { t } = useTranslation();
  const standing = useClock(
    (now) => rankStanding(journey, unlockedRanks, now, announcedSeal),
    sameStanding,
  );
  const text = rankLineText(t, standing);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text.spokenLabel}
      accessibilityHint={t('home.rank.hint')}
      onPress={() => router.navigate('/ranks')}
      style={({ pressed }) => [styles.line, pressed && styles.pressed]}
    >
      <RankEmblem
        circle={text.rank.circle}
        tier={text.rank.tier}
        unlocked={text.unlocked}
        size={sizes.rankLineEmblem}
      />
      {/* The seal mark stays beside the name when the line wraps. */}
      <View style={styles.title}>
        <Text style={styles.name}>{text.name}</Text>
        {text.sealed && <SealMark />}
      </View>
      <Text style={styles.detail}>{text.detail}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  line: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: spacing.m,
    rowGap: spacing.xs,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  title: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
  name: {
    ...typography.rankLineName,
    color: colors.text,
  },
  detail: {
    ...typography.bodyLarge,
    color: colors.textSecondary,
  },
}));
