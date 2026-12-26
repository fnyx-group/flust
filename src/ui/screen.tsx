import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type ScreenProps = {
  children: ReactNode;
  // Tab screens leave the bottom inset to the tab bar.
  bottomInset?: boolean;
  style?: ViewStyle;
};

export function Screen({ children, bottomInset = false, style }: ScreenProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Math.max(spacing.screenTop, insets.top),
          paddingBottom: bottomInset ? insets.bottom + spacing.screen : spacing.screen,
          paddingLeft: insets.left + spacing.screen,
          paddingRight: insets.right + spacing.screen,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
}));
