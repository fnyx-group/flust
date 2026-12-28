import { View } from 'react-native';

import { controlOpacity } from '@/ui/control-opacity';
import type { Icon } from '@/ui/icons';
import { Pressable } from '@/ui/pressable';
import { radii, sizes } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type IconButtonProps = {
  accessibilityLabel: string;
  onPress: () => void;
  icon: Icon;
  disabled?: boolean;
  // Start and end line the icon up with the text at that edge of the screen: back and close, then
  // the calendar. Main, at the end too, is for the main action of a screen, such as a new note. Bare
  // has its icon in the middle, inside a card or a field.
  variant?: 'start' | 'end' | 'main' | 'bare';
};

// The button itself is 48 points wide and high, whatever is drawn in it: a scroll refuses the touches
// outside its bounds, so nothing here relies on a hit slop or on a negative margin.
export function IconButton({
  accessibilityLabel,
  onPress,
  icon: ButtonIcon,
  disabled = false,
  variant = 'start',
}: IconButtonProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant !== 'bare' && styles[ALIGNED[variant]],
        controlOpacity(pressed, disabled),
      ]}
    >
      {variant === 'main' ? (
        <View style={styles.disk}>
          <ButtonIcon color={colors.background} />
        </View>
      ) : (
        <ButtonIcon color={colors.text} />
      )}
    </Pressable>
  );
}

const ALIGNED = { start: 'start', end: 'end', main: 'end' } as const;

const useStyles = makeStyles(({ colors }) => ({
  button: {
    width: sizes.iconButton,
    height: sizes.iconButton,
    alignItems: 'center',
    justifyContent: 'center',
  },
  start: {
    alignItems: 'flex-start',
  },
  end: {
    alignItems: 'flex-end',
  },
  disk: {
    width: sizes.iconDisk,
    height: sizes.iconDisk,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.text,
  },
}));
