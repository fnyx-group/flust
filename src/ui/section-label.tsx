import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

type SectionLabelProps = { children: ReactNode; color?: string };

// Sentence case, never uppercase: the color tells the sections apart.
export function SectionLabel({ children, color }: SectionLabelProps) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      style={[styles.label, { color: color ?? colors.textSecondary }]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    ...typography.sectionLabel,
  },
});
