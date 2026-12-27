import { StyleSheet, Text, type ColorValue } from 'react-native';

import { fonts, maxFontScale, typography } from '@/ui/theme';

// The tab bar keeps its height, so labels grow only so far; on iOS, a long press shows the label
// large, through the large content viewer.
type TabLabelProps = { focused: boolean; color: ColorValue; children: string };

export function TabLabel({ focused, color, children }: TabLabelProps) {
  return (
    <Text
      maxFontSizeMultiplier={maxFontScale.tabLabel}
      style={[typography.tabLabel, styles.label, focused && styles.focused, { color }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    textAlign: 'center',
  },
  focused: {
    fontFamily: fonts.semiBold,
  },
});
