import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Journey } from '@/domain/journey';
import { rankStanding, sameStanding, type RankId } from '@/domain/ranks';
import { useClock } from '@/features/clock/clock-context';
import { currentRankText } from '@/features/ranks/labels';
import { Marker } from '@/ui/marker';
import { RankEmblem } from '@/ui/rank-emblem';
import { scaledType } from '@/ui/scaled-type';
import { SealMark } from '@/ui/seal-mark';
import { radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';
import { useTitleScale } from '@/ui/use-title-scale';

// The padding of the card, and the emblem with its gap.
const BESIDE_NAME = 2 * spacing.screen + sizes.currentRankEmblem + spacing.l;

type CurrentRankCardProps = {
  journey: Journey;
  unlockedRanks: readonly RankId[];
  announcedSeal: number;
};

export function CurrentRankCard({ journey, unlockedRanks, announcedSeal }: CurrentRankCardProps) {
  const { circleColors } = useTheme();
  const styles = useStyles();
  const { t } = useTranslation();
  const standing = useClock(
    (now) => rankStanding(journey, unlockedRanks, now, announcedSeal),
    sameStanding,
  );
  const text = currentRankText(t, standing);
  const { scale } = useTitleScale(text.name, 'heading', BESIDE_NAME);
  const fill = `${Math.round(Math.min(1, Math.max(0, standing.fraction)) * 100)}%` as const;
  return (
    <View accessible accessibilityLabel={text.spokenLabel} style={styles.card}>
      <View style={styles.top}>
        <RankEmblem
          circle={text.rank.circle}
          tier={text.rank.tier}
          unlocked={text.unlocked}
          size={sizes.currentRankEmblem}
        />
        <View style={styles.texts}>
          <Marker color={text.unlocked ? circleColors[text.rank.circle] : undefined}>
            {text.circle}
          </Marker>
          {/* Inside the text, so that the seal mark follows the last word when the name wraps. */}
          <Text
            allowFontScaling={false}
            style={[scaledType(typography.heading, scale), styles.name]}
          >
            {text.name}
            {text.sealed && (
              <>
                {' '}
                <SealMark size={sizes.sealMarkLarge} />
              </>
            )}
          </Text>
          <Text style={styles.detail}>{text.detail}</Text>
        </View>
      </View>
      <View style={styles.track}>
        <View style={[styles.bar, { width: fill }]} />
      </View>
      <View style={styles.ends}>
        <Text style={styles.end}>{text.total}</Text>
        <Text style={[styles.end, styles.target]}>{text.target}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    gap: spacing.l,
    padding: spacing.screen,
    borderRadius: radii.cardLarge,
    backgroundColor: colors.accentSurface,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.l,
  },
  texts: {
    flexShrink: 1,
    gap: spacing.xxs,
  },
  name: {
    color: colors.text,
  },
  detail: {
    ...typography.body,
    color: colors.textSecondary,
  },
  track: {
    height: sizes.rankProgressHeight,
    borderRadius: sizes.rankProgressHeight / 2,
    overflow: 'hidden',
    backgroundColor: colors.separator,
  },
  bar: {
    height: '100%',
    borderRadius: sizes.rankProgressHeight / 2,
    backgroundColor: colors.accent,
  },
  ends: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.s,
  },
  end: {
    ...typography.body,
    color: colors.textSecondary,
  },
  target: {
    textAlign: 'right',
  },
}));
