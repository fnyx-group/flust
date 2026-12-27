import type { Ref } from 'react';
import {
  ScrollView as NativeScrollView,
  SectionList as NativeSectionList,
  StyleSheet,
  type ScrollViewInstance,
  type ScrollViewProps,
  type SectionListProps,
} from 'react-native';

import { titleBleed } from '@/ui/theme';

type Props = Omit<ScrollViewProps, 'overScrollMode'> & {
  ref?: Ref<ScrollViewInstance>;
  // For a scroll that holds a title, whose italic leans past the ends of its lines. A scroll cuts
  // at its edges, so this one takes a little of the screen padding on each side and gives it back
  // to its content, which stays in place.
  titled?: boolean;
};

// Android 12 and later stretch the content at the ends of a scroll, which does not fit the
// design. overScrollMode only applies to Android, so iOS keeps its bounce.
export function ScrollView({ titled = false, style, contentContainerStyle, ...props }: Props) {
  return (
    <NativeScrollView
      {...props}
      style={[titled && styles.wide, style]}
      contentContainerStyle={[contentContainerStyle, titled && styles.inset]}
      overScrollMode="never"
    />
  );
}

// A virtualized list in sections, for lists that can grow to hundreds of rows.
export function SectionList<Item, Section>(
  props: Omit<SectionListProps<Item, Section>, 'overScrollMode'>,
) {
  return <NativeSectionList {...props} overScrollMode="never" />;
}

const styles = StyleSheet.create({
  wide: {
    marginHorizontal: -titleBleed,
  },
  inset: {
    paddingHorizontal: titleBleed,
  },
});
