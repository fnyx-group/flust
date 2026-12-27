import { Pressable, Text, View } from 'react-native';

import type { Icon } from '@/ui/icons';
import { pressedOpacity, radii, sizes, typography } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

type TagProps = {
  icon: Icon;
  label: string;
  // On the violet surface, for something that is on.
  accent?: boolean;
};

const HEIGHT = 36;
const TARGET = 48;

// A short state at the top of a screen, such as the time left.
export function Tag({ icon: TagIcon, label, accent = false }: TagProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.tag, accent && styles.accent]}>
      <TagIcon color={colors.text} size={sizes.iconSmall} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

type TagButtonProps = TagProps & {
  accessibilityLabel?: string;
  accessibilityHint: string;
  onPress: () => void;
};

// A tag that opens something. The hit slop brings its touch target to 48.
export function TagButton({
  accessibilityLabel,
  accessibilityHint,
  onPress,
  ...tag
}: TagButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? tag.label}
      accessibilityHint={accessibilityHint}
      hitSlop={(TARGET - HEIGHT) / 2}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <Tag {...tag} />
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  button: {
    flexShrink: 1,
  },
  tag: {
    flexShrink: 1,
    minHeight: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  accent: {
    backgroundColor: colors.accentSurface,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  label: {
    ...typography.tag,
    flexShrink: 1,
    color: colors.text,
  },
}));
