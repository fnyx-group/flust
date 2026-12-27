import { StyleSheet, View } from 'react-native';

import { emblemDrawing } from '@/ui/emblem-drawing';
import { LockIcon, UnlockedIcon } from '@/ui/icons';
import { PetalsDrawing } from '@/ui/petals-drawing';
import { useTheme } from '@/ui/theme-context';

const SIZE = 164;
const ICON = 26;

// Decoration, over a switch that says the same: petals around a closed lock, or their outline
// around an open one while nothing locks the app.
export function LockEmblem({ on }: { on: boolean }) {
  const { colors } = useTheme();
  const { path, strokeWidth } = emblemDrawing({ circle: 2, tier: 1, unlocked: on, size: SIZE });
  const Icon = on ? LockIcon : UnlockedIcon;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.emblem}
    >
      <PetalsDrawing
        path={path}
        strokeWidth={strokeWidth}
        color={on ? colors.wave : colors.outline}
        size={SIZE}
      />
      <View style={styles.icon}>
        <Icon color={colors.text} size={ICON} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emblem: {
    alignSelf: 'center',
    width: SIZE,
    height: SIZE,
  },
  icon: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
