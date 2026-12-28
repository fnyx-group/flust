import type { Ref } from 'react';
import {
  ScrollView as NativeScrollView,
  SectionList as NativeSectionList,
  type ScrollViewInstance,
  type ScrollViewProps,
  type SectionListProps,
} from 'react-native';

type Fixed = 'overScrollMode' | 'showsVerticalScrollIndicator' | 'showsHorizontalScrollIndicator';

type Props = Omit<ScrollViewProps, Fixed> & {
  ref?: Ref<ScrollViewInstance>;
};

// Android 12 and later stretch the content at the ends of a scroll, which does not fit the
// design. overScrollMode only applies to Android, so iOS keeps its bounce. The content goes up to the
// edge of the scroll, where a scroll bar would be drawn over the end of the texts.
export function ScrollView(props: Props) {
  return <NativeScrollView {...props} {...FIXED} />;
}

// A virtualized list in sections, for lists that can grow to hundreds of rows.
export function SectionList<Item, Section>(props: Omit<SectionListProps<Item, Section>, Fixed>) {
  return <NativeSectionList {...props} {...FIXED} />;
}

const FIXED = {
  overScrollMode: 'never',
  showsVerticalScrollIndicator: false,
  showsHorizontalScrollIndicator: false,
} as const;
