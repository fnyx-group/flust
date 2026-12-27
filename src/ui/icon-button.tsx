import type { ReactNode } from 'react';
import { Pressable } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import { radii, sizes } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type IconButtonProps = {
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
  disabled?: boolean;
  // Main for the main action of a screen, such as a new note, in the colors of a filled button.
  variant?: 'surface' | 'main';
};

// The button is drawn at 40 points; the hit slop brings the touch target to 48.
export function IconButton({
  accessibilityLabel,
  onPress,
  children,
  disabled = false,
  variant = 'surface',
}: IconButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'main' && styles.main,
        controlOpacity(pressed, disabled),
      ]}
    >
      {children}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    borderRadius: radii.iconButton,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  main: {
    backgroundColor: colors.button,
  },
}));
