import { Children, type ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/ui/theme-context';

// Rows on the screen's own background, with a line above the first one and under each.
export function RowGroup({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      {Children.toArray(children).map((child, index) => (
        <View key={index} style={styles.row}>
          {child}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  group: {
    borderTopWidth: 1,
    borderColor: colors.separator,
  },
  row: {
    borderBottomWidth: 1,
    borderColor: colors.separator,
  },
}));
