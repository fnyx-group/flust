import type { Ref } from 'react';
import {
  ScrollView as NativeScrollView,
  SectionList as NativeSectionList,
  type ScrollViewInstance,
  type ScrollViewProps,
  type SectionListProps,
} from 'react-native';

type Props = Omit<ScrollViewProps, 'overScrollMode'> & {
  ref?: Ref<ScrollViewInstance>;
};

// Android 12 and later stretch the content at the ends of a scroll, which does not fit the
// design. overScrollMode only applies to Android, so iOS keeps its bounce.
export function ScrollView(props: Props) {
  return <NativeScrollView {...props} overScrollMode="never" />;
}

// A virtualized list in sections, for lists that can grow to hundreds of rows.
export function SectionList<Item, Section>(
  props: Omit<SectionListProps<Item, Section>, 'overScrollMode'>,
) {
  return <NativeSectionList {...props} overScrollMode="never" />;
}
