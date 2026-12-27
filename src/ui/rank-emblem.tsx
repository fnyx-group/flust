import type { Rank } from '@/domain/ranks';
import { emblemDrawing } from '@/ui/emblem-drawing';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { useTheme } from '@/ui/theme-context';

type RankEmblemProps = {
  circle: Rank['circle'];
  tier: Rank['tier'];
  unlocked: boolean;
  size: number;
};

// Unlocked, the petals of the rank in the color of its circle; locked, their outline in the locked
// color.
export function RankEmblem({ circle, tier, unlocked, size }: RankEmblemProps) {
  const { colors, circleColors } = useTheme();
  const { path, strokeWidth } = emblemDrawing({ circle, tier, unlocked, size });
  return (
    <PetalsDrawing
      path={path}
      strokeWidth={strokeWidth}
      color={unlocked ? circleColors[circle] : colors.locked}
      size={size}
    />
  );
}
