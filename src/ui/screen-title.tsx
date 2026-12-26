import { Text } from 'react-native';

import { typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

export function ScreenTitle({ children }: { children: string }) {
  const styles = useStyles();
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  title: {
    ...typography.screenTitle,
    color: colors.text,
  },
}));
