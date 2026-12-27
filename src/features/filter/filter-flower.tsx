import { StyleSheet, View } from 'react-native';

import { FilterIcon, FilterOnIcon } from '@/ui/icons';
import { PETALS_BOX, petalsPath, type Petals } from '@/ui/petals';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { useTheme } from '@/ui/theme-context';

const PETALS: Petals = { lobes: 7, lines: 32, inner: 0.42, outer: 0.96, twist: 0.258, turn: 0 };
const PATH = petalsPath(PETALS);
const STROKE = (0.94 * PETALS_BOX) / 260;
// The first and the last curves only, as for a locked emblem: the two differ by their shape.
const OUTLINE = petalsPath({ ...PETALS, lines: 2 });

type FilterFlowerProps = {
  size: number;
  // The outline of the petals only, for a filter that is not on.
  outlined?: boolean;
  // The shield has a check only where the filter reads as on.
  checked?: boolean;
};

// A flower around the shield of the filter. Decoration: the text beside it says the state.
export function FilterFlower({ size, outlined = false, checked = false }: FilterFlowerProps) {
  const { colors } = useTheme();
  const Shield = checked ? FilterOnIcon : FilterIcon;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.flower}
    >
      <PetalsDrawing
        path={outlined ? OUTLINE : PATH}
        strokeWidth={outlined ? PETALS_BOX / size : STROKE}
        color={outlined ? colors.outline : colors.accentText}
        size={size}
      />
      <View style={styles.shield}>
        <Shield color={outlined ? colors.textSecondary : colors.text} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flower: {
    alignItems: 'center',
  },
  shield: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
