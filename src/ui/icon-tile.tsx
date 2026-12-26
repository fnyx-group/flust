import type { ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';

import type { IconProps } from '@/ui/icons/line-icon';
import { radii, sizes, tint } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

type IconTileProps = { icon: ComponentType<IconProps>; color: string };

// The icon of a row on a faint square of its own color. Decoration: the row's label says it all.
export function IconTile({ icon: Icon, color }: IconTileProps) {
  const { tints } = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.tile, { backgroundColor: tint(color, tints.tile) }]}
    >
      <Icon color={color} size={sizes.icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: sizes.iconTile,
    height: sizes.iconTile,
    borderRadius: radii.iconTile,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
