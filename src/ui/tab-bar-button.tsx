import type { BottomTabBarButtonProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';

import { radii, sizes, spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// Replaces the default Android ripple, which is borderless and spreads over the neighboring tabs,
// with a highlight that stays inside the tab, the same on both platforms. Only the props a
// Pressable understands are passed on; the others are for the web or for the default ripple.
// It is React Native's own: the bar stays in place, so a tap on it is never one meant for something
// else, and does not wait (src/ui/pressable.tsx).
export function TabBarButton({
  children,
  style,
  onPress,
  onLongPress,
  testID,
  role,
  'aria-label': ariaLabel,
  'aria-selected': ariaSelected,
  accessibilityLargeContentTitle,
  accessibilityShowsLargeContentViewer,
}: BottomTabBarButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      role={role}
      aria-label={ariaLabel}
      aria-selected={ariaSelected}
      accessibilityLargeContentTitle={accessibilityLargeContentTitle}
      accessibilityShowsLargeContentViewer={accessibilityShowsLargeContentViewer}
      style={style}
    >
      {({ pressed }) => (
        <>
          <View style={[styles.highlight, pressed && styles.pressed]} />
          {ariaSelected === true && <View style={styles.line} />}
          {children}
        </>
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  highlight: {
    position: 'absolute',
    top: spacing.xs,
    bottom: spacing.xs,
    left: spacing.xs,
    right: spacing.xs,
    pointerEvents: 'none',
    borderRadius: radii.tabHighlight,
  },
  // Under the top border of the bar, over the active tab.
  line: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: sizes.tabLineWidth,
    height: sizes.tabLineHeight,
    borderBottomLeftRadius: sizes.tabLineHeight,
    borderBottomRightRadius: sizes.tabLineHeight,
    pointerEvents: 'none',
    backgroundColor: colors.accent,
  },
  pressed: {
    backgroundColor: colors.separator,
  },
}));
