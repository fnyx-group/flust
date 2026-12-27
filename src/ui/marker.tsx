import { Text } from 'react-native';

import { typography } from '@/ui/theme';
import { useTheme } from '@/ui/theme-context';

// A short label in small spaced capitals, over what it names. The capitals are a style that both
// platforms apply to the text itself, and a screen reader can spell a word in capitals: it gets the
// text as the translation writes it.
export function Marker({ children, color }: { children: string; color?: string }) {
  const { colors } = useTheme();
  return (
    <Text
      accessibilityLabel={children}
      style={[typography.marker, { color: color ?? colors.textSecondary }]}
    >
      {children}
    </Text>
  );
}
