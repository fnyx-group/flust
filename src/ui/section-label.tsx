import type { ReactNode } from 'react';
import { StyleSheet, Text } from 'react-native';

import { typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

type SectionLabelProps = {
  children: ReactNode;
  // What the label is over. Emergency is for the numbers to call in danger only.
  over?: 'rows' | 'text' | 'question' | 'emergency';
};

const COLORS = {
  rows: 'textSecondary',
  text: 'text',
  question: 'text',
  emergency: 'danger',
} as const;

// One rule for every screen: gray over a group of rows, which are what one reads, and the text color
// over a paragraph or a question, which would be lost without its label. Sentence case, never
// uppercase.
export function SectionLabel({ children, over = 'rows' }: SectionLabelProps) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.label, { color: colors[COLORS[over]] }]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    ...typography.sectionLabel,
  },
});
