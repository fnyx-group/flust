import { Pressable } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import type { Icon } from '@/ui/icons';
import { radii, sizes } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type IconButtonProps = {
  accessibilityLabel: string;
  onPress: () => void;
  icon: Icon;
  disabled?: boolean;
  // Main for the main action of a screen, such as a new note. Bare, without its ring, inside a card.
  variant?: 'ring' | 'main' | 'bare';
};

// The button is drawn at 42 points; the hit slop brings the touch target to 48.
export function IconButton({
  accessibilityLabel,
  onPress,
  icon: ButtonIcon,
  disabled = false,
  variant = 'ring',
}: IconButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={3}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant !== 'bare' && styles[variant],
        controlOpacity(pressed, disabled),
      ]}
    >
      <ButtonIcon color={variant === 'main' ? colors.background : colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    borderWidth: 1,
    borderColor: colors.separator,
  },
  main: {
    backgroundColor: colors.text,
  },
}));
