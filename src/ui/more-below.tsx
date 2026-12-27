import { useRef, useState } from 'react';
import {
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { ExpandIcon } from '@/ui/icons';
import { spacing } from '@/ui/theme';
import { makeStyles, useTheme } from '@/ui/theme-context';

// A part of a line under the edge is not worth a sign.
const HIDDEN_AT_LEAST = 8;
// Wider than the gap it is in, which its lines do not fill.
const SIZE = 24;

// Whether a scroll has more to show under its bottom edge. `watch` is for the scroll.
export function useMoreBelow() {
  const room = useRef({ height: 0, content: 0, offset: 0 });
  const [more, setMore] = useState(false);

  function measure(next: Partial<typeof room.current>) {
    Object.assign(room.current, next);
    const { height, content, offset } = room.current;
    setMore(content - height - offset > HIDDEN_AT_LEAST);
  }

  const watch = {
    onLayout: ({ nativeEvent }: LayoutChangeEvent) =>
      measure({ height: nativeEvent.layout.height }),
    onContentSizeChange: (_width: number, content: number) => measure({ content }),
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      measure({ offset: nativeEvent.contentOffset.y }),
    scrollEventThrottle: 16,
  };
  return { more, watch };
}

// A line where the text is cut, and a chevron in the gap above the buttons: over no word, and without
// taking any room from the text. First in the view of the buttons, whose top padding is that gap.
export function MoreBelow({ shown }: { shown: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  if (!shown) return null;
  return (
    <View
      testID="more-below"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.more}
    >
      <ExpandIcon color={colors.text} size={SIZE} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  more: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: spacing.m,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.separator,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
}));
