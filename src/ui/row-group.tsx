import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { radii } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';

// A card of rows, with a separator line between them.
export function RowGroup({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      {Children.toArray(children).map((child, index) => (
        <View key={index} style={index > 0 && styles.separated}>
          {child}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.cardLarge,
    overflow: 'hidden',
  },
  separated: {
    borderTopWidth: 1,
    borderTopColor: colors.separator,
  },
}));
