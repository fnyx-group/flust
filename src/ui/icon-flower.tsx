import { StyleSheet, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { petalsPath, PETALS_BOX, type Petals } from '@/ui/petals';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { sizes } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

const PETALS: Omit<Petals, 'lobes'> = {
  lines: 32,
  inner: 0.42,
  outer: 0.96,
  twist: 0.258,
  turn: 0,
};
const LINE_WIDTH = (0.94 * PETALS_BOX) / 260;
const PATHS = {
  4: petalsPath({ ...PETALS, lobes: 4 }),
  7: petalsPath({ ...PETALS, lobes: 7 }),
} as const;
// The first and the last curves only, as for a locked emblem: the two differ by their shape.
const OUTLINES = {
  4: petalsPath({ ...PETALS, lobes: 4, lines: 2 }),
  7: petalsPath({ ...PETALS, lobes: 7, lines: 2 }),
} as const;

type IconFlowerProps = {
  petals: keyof typeof PATHS;
  icon: Icon;
  size: number;
  // The outline of the petals only, for something that is not on.
  outlined?: boolean;
  // For something else than the violet of what goes well.
  color?: string;
};

// A still flower around an icon. Decoration: the text beside it says what it stands for.
export function IconFlower({
  petals,
  icon: FlowerIcon,
  size,
  outlined = false,
  color,
}: IconFlowerProps) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <PetalsDrawing
        path={(outlined ? OUTLINES : PATHS)[petals]}
        strokeWidth={outlined ? PETALS_BOX / size : LINE_WIDTH}
        color={outlined ? colors.outline : (color ?? colors.accentText)}
        size={size}
      />
      <View style={styles.center}>
        <FlowerIcon
          color={outlined ? colors.textSecondary : colors.text}
          size={size < 160 ? sizes.icon : sizes.stateIcon}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
