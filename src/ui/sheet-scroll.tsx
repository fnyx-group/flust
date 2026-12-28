import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { MoreBelow, useMoreBelow } from '@/ui/more-below';
import { ScrollView } from '@/ui/scroll-view';
import { spacing } from '@/ui/theme';

type SheetScrollProps = {
  children: ReactNode;
  // Always on screen, under what scrolls.
  actions: ReactNode;
};

// What a sheet holds. It is as high as its content, and scrolls when that is higher than the screen
// leaves, with a sign over the buttons while there is more to read. Mounted with each opening, so it
// starts from the top.
export function SheetScroll({ children, actions }: SheetScrollProps) {
  const { more, watch } = useMoreBelow();
  return (
    <View style={styles.sheet}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} {...watch}>
        {children}
      </ScrollView>
      <View style={styles.actions}>
        <MoreBelow shown={more} />
        {actions}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flexShrink: 1,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  content: {
    gap: spacing.l,
  },
  actions: {
    gap: spacing.xs,
    paddingTop: spacing.xl,
  },
});
