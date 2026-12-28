import { StyleSheet, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { petalsPath, PETALS_BOX, type Petals } from '@/ui/petals';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { useTheme } from '@/ui/theme-context';

const PETALS: Petals = {
  lobes: 7,
  lines: 32,
  inner: 0.42,
  outer: 0.96,
  twist: 0.258,
  turn: 0,
};
const LINE_WIDTH = (0.94 * PETALS_BOX) / 260;
const PATH = petalsPath(PETALS);
// The first and the last curves only, as for a locked emblem: the two differ by their shape.
const OUTLINE = petalsPath({ ...PETALS, lines: 2 });

type IconFlowerProps = {
  icon: Icon;
  size: number;
  // The outline of the petals only, for something that is not on.
  outlined?: boolean;
};

// The flower of the filter, around an icon, still. Decoration: the text beside it says what it stands
// for.
export function IconFlower({ icon: FlowerIcon, size, outlined = false }: IconFlowerProps) {
  const { colors } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <PetalsDrawing
        path={outlined ? OUTLINE : PATH}
        strokeWidth={outlined ? PETALS_BOX / size : LINE_WIDTH}
        color={outlined ? colors.outline : colors.accentText}
        size={size}
      />
      <View style={styles.center}>
        <FlowerIcon color={outlined ? colors.textSecondary : colors.text} />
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
