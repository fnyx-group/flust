import { Text, View } from 'react-native';

import type { Identity } from '@/features/discreet/identity';
import { NotebookAppIcon } from '@/features/discreet/notebook-app-icon';
import { AppIcon } from '@/ui/brand/app-icon';
import { ChoiceCard, ChoiceMark } from '@/ui/choice';
import { Pressable } from '@/ui/pressable';
import { pressedOpacity, radii, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';

type IdentityChoiceProps = {
  identity: Identity;
  name: string;
  subtitle: string;
  checked: boolean;
  disabled: boolean;
  onPress: () => void;
};

// The icon and the name of a home screen, on a tile beside the other one. Large text leaves a tile
// no room for its words: the choice is then a card of a list.
export function IdentityChoice({
  identity,
  name,
  subtitle,
  checked,
  disabled,
  onPress,
}: IdentityChoiceProps) {
  const styles = useStyles();
  const large = useLargeText();
  const Icon = identity === 'discreet' ? NotebookAppIcon : AppIcon;
  if (large) {
    return (
      <ChoiceCard checked={checked} disabled={disabled} onPress={onPress}>
        <Icon size={sizes.identityIcon} />
        <View style={styles.text}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
      </ChoiceCard>
    );
  }
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        checked && styles.checkedTile,
        pressed && styles.pressed,
      ]}
    >
      <Icon size={sizes.identityTileIcon} />
      <View style={styles.tileText}>
        <Text style={[styles.name, styles.centered]}>{name}</Text>
        <Text style={[styles.subtitle, styles.centered]}>{subtitle}</Text>
      </View>
      <ChoiceMark checked={checked} outlined />
    </Pressable>
  );
}

const BORDER = 1.7;

const useStyles = makeStyles(({ colors }) => ({
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.m,
    paddingHorizontal: spacing.m - BORDER,
    paddingVertical: spacing.xl - BORDER,
    borderRadius: radii.card,
    // Always there, so that nothing moves with the choice.
    borderWidth: BORDER,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  checkedTile: {
    borderColor: colors.accentText,
    backgroundColor: colors.accentSurface,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  // Takes the free height, so that the marks of both tiles are on one line.
  tileText: {
    flexGrow: 1,
    gap: spacing.xs,
  },
  text: {
    flex: 1,
    gap: spacing.xs,
  },
  centered: {
    textAlign: 'center',
  },
  name: {
    ...typography.row,
    color: colors.text,
  },
  subtitle: {
    ...typography.detail,
    color: colors.textSecondary,
  },
}));
