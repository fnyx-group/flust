import { StyleSheet, View } from 'react-native';

import type { Rank } from '@/domain/ranks';
import { RankEmblem } from '@/ui/rank-emblem';
import { SealMark } from '@/ui/seal-mark';

// The seal mark fits in the free space at the center of the petals.
export const SEAL_MARK_SHARE = 0.11;

type LargeEmblemProps = {
  rank: Rank;
  unlocked: boolean;
  // A yearly seal has its mark on the emblem.
  sealed: boolean;
  size: number;
};

export function LargeEmblem({ rank, unlocked, sealed, size }: LargeEmblemProps) {
  return (
    <View>
      <RankEmblem circle={rank.circle} tier={rank.tier} unlocked={unlocked} size={size} />
      {sealed && (
        <View style={styles.seal}>
          <SealMark size={Math.round(size * SEAL_MARK_SHARE)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  seal: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
