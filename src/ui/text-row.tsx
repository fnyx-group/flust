import { Text } from 'react-native';

import { spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

type TextRowProps = {
  children: string;
  // For a text that can appear while the screen is open: TalkBack reads it then.
  announced?: boolean;
};

// A row of a RowGroup that only says something.
export function TextRow({ children, announced = false }: TextRowProps) {
  const styles = useStyles();
  return (
    <Text accessibilityLiveRegion={announced ? 'polite' : 'none'} style={styles.text}>
      {children}
    </Text>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  text: {
    ...typography.paragraphSmall,
    paddingVertical: spacing.l,
    color: colors.text,
  },
}));
